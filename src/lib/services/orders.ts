import "server-only";
import { FINAL_STATUSES, STATUS_LABEL, type OrderStatus } from "@/config/domain";
import { repo } from "@/lib/data";
import { logHistory } from "@/lib/history";
import type { OrderWithRelations, ServiceOrder, Session } from "@/lib/types";
import { minutesBetween, nowIso } from "@/lib/utils";
import type { AutomationEvent } from "@/lib/automation/engine";

export class BusinessError extends Error {
  status = 422;
}

const NEEDS_ASSIGNEE: OrderStatus[] = ["agendada", "em_execucao", "aguardando_material", "concluida"];

export async function changeStatus(
  session: Session, orderId: string, to: OrderStatus,
  opts: { expectedVersion?: number; note?: string; scheduledFor?: string | null } = {},
): Promise<{ order: ServiceOrder; events: AutomationEvent[] }> {
  const cid = session.companyId;
  const order = await repo().getOrder(cid, orderId);
  if (!order) throw new BusinessError("Ordem não encontrada");
  const from = order.status;
  if (from === to) return { order, events: [] };
  if (FINAL_STATUSES.includes(from)) throw new BusinessError(`Ordens ${STATUS_LABEL[from].toLowerCase()}s não podem mudar de status.`);
  if (NEEDS_ASSIGNEE.includes(to) && !order.assigned_professional_id)
    throw new BusinessError("Atribua um responsável (aprovação da triagem) antes de avançar esta ordem.");
  if (to === "cancelada" && !opts.note?.trim()) throw new BusinessError("Informe o motivo do cancelamento.");

  const ts = nowIso();
  const patch: Partial<ServiceOrder> = { status: to };
  if (to === "agendada") patch.scheduled_for = opts.scheduledFor ?? order.scheduled_for ?? new Date(Date.now() + 24 * 3600_000).toISOString();
  if (to === "em_execucao" && !order.started_at) patch.started_at = ts;
  if (to === "concluida") {
    patch.completed_at = ts;
    patch.duration_minutes = minutesBetween(order.created_at, ts);
    patch.execution_minutes = order.started_at ? minutesBetween(order.started_at, ts) : null;
  }
  if (to === "cancelada") patch.cancelled_at = ts;
  if (from === "aguardando_aprovacao" && to !== "cancelada") patch.requires_review = false;

  const updated = await repo().updateOrder(cid, order.id, patch, opts.expectedVersion);
  await logHistory(cid, updated, "status",
    `Status alterado: ${STATUS_LABEL[from]} → ${STATUS_LABEL[to]}${opts.note ? ` — ${opts.note}` : ""}.`,
    session.name, { from, to, user_id: session.uid, at: ts });

  return {
    order: updated,
    events: [{
      type: "order.status_changed", companyId: cid, orderId: order.id, key: `order.status_changed:${order.id}:v${updated.version}`,
      payload: { from, to, version: updated.version, note: opts.note ?? null },
    }],
  };
}

export async function assignProfessional(
  session: Session, orderId: string, professionalId: string, opts: { expectedVersion?: number } = {},
): Promise<{ order: ServiceOrder; events: AutomationEvent[] }> {
  const cid = session.companyId;
  const order = await repo().getOrder(cid, orderId);
  if (!order) throw new BusinessError("Ordem não encontrada");
  if (FINAL_STATUSES.includes(order.status)) throw new BusinessError("Ordem encerrada não pode ser reatribuída.");
  const pro = await repo().getProfessional(cid, professionalId);
  if (!pro || pro.status !== "ativo") throw new BusinessError("Profissional inválido ou inativo.");
  if (order.assigned_professional_id === pro.id) return { order, events: [] };
  const prev = order.assigned_professional_id ? await repo().getProfessional(cid, order.assigned_professional_id) : null;

  const updated = await repo().updateOrder(cid, order.id, { assigned_professional_id: pro.id }, opts.expectedVersion);
  const manual = order.suggested_professional_id && order.suggested_professional_id !== pro.id;
  await logHistory(cid, updated, "distribuicao",
    prev ? `Reatribuída de ${prev.name} para ${pro.name}.` : `Atribuída a ${pro.name}${manual ? " (escolha manual, diferente da sugestão)" : " (sugestão confirmada)"}.`,
    session.name, { professional_id: pro.id, previous_id: prev?.id ?? null, manual_override: !!manual });

  return {
    order: updated,
    events: [{
      type: "order.assigned", companyId: cid, orderId: order.id, key: `order.assigned:${order.id}:${pro.id}:v${updated.version}`,
      payload: { professional_id: pro.id, version: updated.version },
    }],
  };
}

/** Revisão humana da triagem: confirma (ou altera) responsável e agenda. */
export async function approveTriage(
  session: Session, orderId: string, professionalId: string, scheduledFor: string | null,
) {
  const order = await repo().getOrder(session.companyId, orderId);
  if (!order) throw new BusinessError("Ordem não encontrada");
  if (order.status !== "aguardando_aprovacao" && order.status !== "em_analise" && order.status !== "recebida")
    throw new BusinessError("Esta ordem não está aguardando aprovação.");
  const a = await assignProfessional(session, orderId, professionalId);
  await logHistory(session.companyId, a.order, "aprovacao", `Triagem revisada e aprovada por ${session.name}.`, session.name, {
    classification_engine: order.classification?.engine ?? null,
  });
  const s = await changeStatus(session, orderId, "agendada", { scheduledFor });
  return { order: s.order, events: [...a.events, ...s.events] };
}

export async function withRelations(companyId: string, orders: ServiceOrder[]): Promise<OrderWithRelations[]> {
  const [clients, team, requests] = await Promise.all([
    repo().listClients(companyId), repo().listProfessionals(companyId), repo().listRequests(companyId),
  ]);
  const cm = new Map(clients.map((c) => [c.id, c]));
  const pm = new Map(team.map((p) => [p.id, p]));
  const rm = new Map(requests.map((r) => [r.id, r]));
  return orders.map((o) => ({
    ...o,
    client: cm.get(o.client_id) ?? null,
    request: rm.get(o.request_id) ?? null,
    assigned: o.assigned_professional_id ? pm.get(o.assigned_professional_id) ?? null : null,
    suggested: o.suggested_professional_id ? pm.get(o.suggested_professional_id) ?? null : null,
  }));
}
