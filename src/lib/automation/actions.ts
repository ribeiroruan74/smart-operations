import "server-only";
import { repo } from "@/lib/data";
import { classifyRequest } from "@/lib/ai/classifier";
import { openCountByProfessional, suggestProfessional } from "@/lib/assignment";
import { logHistory } from "@/lib/history";
import { notify, renderMessage, STATUS_TEMPLATE, TEMPLATE_LABEL, type Template } from "@/lib/notifications";
import { SLA_HOURS, STATUS_LABEL, PRIORITY_LABEL, type OrderStatus } from "@/config/domain";
import type { ServiceOrder } from "@/lib/types";
import { minutesBetween } from "@/lib/utils";
import type { AutomationEvent } from "./engine";

/** Erro não recuperável: o motor não faz novas tentativas. */
export class FatalError extends Error {}

export interface ActionCtx {
  companyId: string;
  orderId: string | null;
  payload: Record<string, unknown>;
  executionId: string;
  mode: "local" | "n8n";
}
export interface ActionResult {
  summary: string;
  next?: AutomationEvent[];
}

const actor = (ctx: ActionCtx) => (ctx.mode === "n8n" ? "n8n" : "Automação");

async function loadOrder(ctx: ActionCtx) {
  if (!ctx.orderId) throw new FatalError("Evento sem ordem associada");
  const order = await repo().getOrder(ctx.companyId, ctx.orderId);
  if (!order) throw new FatalError(`Ordem ${ctx.orderId} não encontrada`);
  return order;
}

/** Envia a notificação uma única vez por (ordem, modelo, destinatário, chave) — evita duplicidade em retentativas. */
async function notifyOnce(ctx: ActionCtx, order: ServiceOrder, args: Omit<Parameters<typeof notify>[0], "companyId" | "order">, dedupeKey: string) {
  const sent = await repo().listNotifications(ctx.companyId, { orderId: order.id });
  const already = sent.find(
    (n) => n.template === args.template && n.recipient_name === args.recipientName && n.status !== "falhou" &&
      (n.message === args.message || dedupeKey === "once"),
  );
  if (already) return { notification: already, skipped: true };
  const notification = await notify({ ...args, companyId: ctx.companyId, order });
  return { notification, skipped: false };
}

const modeLabel = (m: string) => (m === "real" ? "WhatsApp real" : m === "simulado" ? "simulada" : "painel");

export const ACTIONS: Record<string, (ctx: ActionCtx) => Promise<ActionResult>> = {
  /** 01 — Recebimento */
  async recebimento(ctx) {
    let order = await loadOrder(ctx);
    const client = await repo().getClient(ctx.companyId, order.client_id);
    if (!client) throw new FatalError("Cliente da solicitação não encontrado");

    if (order.status === "recebida") {
      order = await repo().updateOrder(ctx.companyId, order.id, { status: "em_analise" });
      await logHistory(ctx.companyId, order, "status", "Status alterado: Recebida → Em análise.", actor(ctx), { from: "recebida", to: "em_analise" });
    }
    const c = await notifyOnce(ctx, order, {
      recipientType: "cliente", recipientName: client.name, phone: client.phone, template: "solicitacao_recebida",
      message: renderMessage("solicitacao_recebida", { order, name: client.name }),
    }, "once");
    await notifyOnce(ctx, order, {
      recipientType: "gestor", recipientName: "Gestão", template: "nova_solicitacao_gestor",
      message: renderMessage("nova_solicitacao_gestor", { order, name: "Gestão" }),
    }, "once");
    if (!c.skipped)
      await logHistory(ctx.companyId, order, "notificacao", `Confirmação de recebimento enviada ao cliente (${modeLabel(c.notification.mode)}).`, actor(ctx), { template: "solicitacao_recebida", mode: c.notification.mode });

    return {
      summary: `Solicitação ${order.protocol} validada; cliente e gestor notificados.`,
      next: [{ type: "order.classify", companyId: ctx.companyId, orderId: order.id, key: `order.classify:${order.id}` }],
    };
  },

  /** 02 — Classificação inteligente */
  async classificacao(ctx) {
    const order = await loadOrder(ctx);
    const [request, client, categories, team, orders] = await Promise.all([
      repo().getRequest(ctx.companyId, order.request_id),
      repo().getClient(ctx.companyId, order.client_id),
      repo().listCategories(ctx.companyId),
      repo().listProfessionals(ctx.companyId),
      repo().listOrders(ctx.companyId),
    ]);
    if (!request || !client) throw new FatalError("Solicitação incompleta");
    const cls = await classifyRequest(
      {
        description: request.description, service_type: request.service_type, urgency: request.urgency,
        address: request.address, phone: client.phone, email: client.email, attachments_count: request.attachments.length,
      },
      categories, team, openCountByProfessional(orders),
    );
    const cat = categories.find((c) => c.slug === cls.category);
    const slaH = cat?.sla_hours ?? SLA_HOURS[cls.urgency];
    const due = new Date(new Date(order.created_at).getTime() + slaH * 3600_000).toISOString();
    const updated = await repo().updateOrder(ctx.companyId, order.id, {
      category: cls.category, priority: cls.urgency, classification: cls, requires_review: true,
      suggested_professional_id: cls.suggested_professional_id, due_at: due,
      title: `${cat?.name ?? "Serviço"} — ${client.company_name || client.name}`,
    });
    const engine = cls.engine === "openai" ? `IA (${cls.model})` : cls.fallback_reason ? "regras (fallback da IA)" : "regras";
    await logHistory(
      ctx.companyId, updated, "classificacao",
      `Classificada como ${cat?.name ?? cls.category}, prioridade ${PRIORITY_LABEL[cls.urgency]} — motor: ${engine}, confiança ${Math.round(cls.confidence * 100)}%. ${cls.missing_info.length} informação(ões) ausente(s).`,
      actor(ctx), { engine: cls.engine, category: cls.category, urgency: cls.urgency, fallback: !!cls.fallback_reason },
    );
    return {
      summary: `Classificada (${engine}): ${cat?.name ?? cls.category} · ${PRIORITY_LABEL[cls.urgency]}.`,
      next: [{ type: "order.distribute", companyId: ctx.companyId, orderId: order.id, key: `order.distribute:${order.id}` }],
    };
  },

  /** 03 — Distribuição de tarefas (sugestão + revisão humana) */
  async distribuicao(ctx) {
    const order = await loadOrder(ctx);
    if (!order.category) throw new Error("Ordem ainda não classificada");
    const [team, orders] = await Promise.all([repo().listProfessionals(ctx.companyId), repo().listOrders(ctx.companyId)]);
    const load = openCountByProfessional(orders);
    let suggestedId = order.classification?.suggested_professional_id ?? null;
    let reason = order.classification?.suggestion_reason ?? "";
    const current = team.find((p) => p.id === suggestedId);
    if (!current || current.availability === "ausente" || current.status !== "ativo") {
      const s = suggestProfessional(order.category, team, load);
      suggestedId = s.professional?.id ?? null;
      reason = s.reason;
    }
    const name = team.find((p) => p.id === suggestedId)?.name ?? null;
    const updated = await repo().updateOrder(ctx.companyId, order.id, {
      suggested_professional_id: suggestedId, status: order.status === "em_analise" || order.status === "recebida" ? "aguardando_aprovacao" : order.status,
    });
    await logHistory(ctx.companyId, updated, "distribuicao",
      name ? `Responsável sugerido: ${name}. ${reason} Aguardando aprovação do gestor.` : `Sem responsável sugerido: ${reason}`,
      actor(ctx), { suggested_professional_id: suggestedId });
    if (order.status !== updated.status)
      await logHistory(ctx.companyId, updated, "status", `Status alterado: ${STATUS_LABEL[order.status]} → ${STATUS_LABEL[updated.status]}.`, actor(ctx), { from: order.status, to: updated.status });
    await notifyOnce(ctx, updated, {
      recipientType: "gestor", recipientName: "Gestão", template: "triagem_pendente_gestor",
      message: renderMessage("triagem_pendente_gestor", { order: updated, name: "Gestão", professional: name }),
    }, "once");
    return { summary: name ? `Sugerido ${name}; aguardando aprovação humana.` : "Sem sugestão automática; atribuição manual pendente." };
  },

  /** 04 — Notificação da equipe */
  async notificacao_equipe(ctx) {
    const order = await loadOrder(ctx);
    const proId = (ctx.payload.professional_id as string) ?? order.assigned_professional_id;
    if (!proId) throw new FatalError("Ordem sem responsável");
    const pro = await repo().getProfessional(ctx.companyId, proId);
    if (!pro) throw new FatalError("Profissional não encontrado");
    const r = await notifyOnce(ctx, order, {
      recipientType: "equipe", recipientName: pro.name, phone: pro.phone, template: "ordem_atribuida",
      message: renderMessage("ordem_atribuida", { order, name: pro.name }),
    }, String(ctx.payload.version ?? ""));
    if (!r.skipped)
      await logHistory(ctx.companyId, order, "notificacao", `${pro.name} notificado(a) sobre a atribuição (${modeLabel(r.notification.mode)}).`, actor(ctx), { template: "ordem_atribuida", mode: r.notification.mode });
    return { summary: `${pro.name} notificado(a) (${modeLabel(r.notification.mode)}).` };
  },

  /** 05 — Atualização de status */
  async atualizacao_status(ctx) {
    const order = await loadOrder(ctx);
    const to = ctx.payload.to as OrderStatus;
    const from = ctx.payload.from as OrderStatus;
    const version = ctx.payload.version as number;
    const next: AutomationEvent[] = [];
    if (to === "concluida") {
      next.push({ type: "order.completed", companyId: ctx.companyId, orderId: order.id, key: `order.completed:${order.id}`, payload: { version } });
    } else if (STATUS_TEMPLATE[to]) {
      next.push({
        type: "client.notify", companyId: ctx.companyId, orderId: order.id,
        key: `client.notify:${order.id}:${to}:v${version}`, payload: { template: STATUS_TEMPLATE[to], reason: ctx.payload.note ?? null },
      });
    }
    return {
      summary: `Mudança ${STATUS_LABEL[from]} → ${STATUS_LABEL[to]} processada${next.length ? `; próxima etapa: ${next[0].type === "order.completed" ? "conclusão" : "comunicação ao cliente"}` : "; sem comunicação necessária"}.`,
      next,
    };
  },

  /** 06 — Comunicação ao cliente */
  async comunicacao_cliente(ctx) {
    const order = await loadOrder(ctx);
    const template = ctx.payload.template as Template;
    const client = await repo().getClient(ctx.companyId, order.client_id);
    if (!client) throw new FatalError("Cliente não encontrado");
    const pro = order.assigned_professional_id ? await repo().getProfessional(ctx.companyId, order.assigned_professional_id) : null;
    const message = renderMessage(template, { order, name: client.name, professional: pro?.name, extra: (ctx.payload.reason as string) ?? undefined });
    const r = await notifyOnce(ctx, order, {
      recipientType: "cliente", recipientName: client.name, phone: client.phone, template, message,
    }, template === "servico_concluido" ? "once" : message);
    if (!r.skipped)
      await logHistory(ctx.companyId, order, "notificacao", `Cliente notificado: ${TEMPLATE_LABEL[template]} (${modeLabel(r.notification.mode)}).`, actor(ctx), { template, mode: r.notification.mode });
    return { summary: `Cliente notificado: ${TEMPLATE_LABEL[template]} (${modeLabel(r.notification.mode)}).` };
  },

  /** 07 — Conclusão da ordem */
  async conclusao(ctx) {
    let order = await loadOrder(ctx);
    if (order.status !== "concluida") throw new FatalError("Ordem não está concluída");
    const completedAt = order.completed_at ?? new Date().toISOString();
    const duration = minutesBetween(order.created_at, completedAt);
    const execution = order.started_at ? minutesBetween(order.started_at, completedAt) : null;
    if (order.duration_minutes !== duration || order.execution_minutes !== execution) {
      order = await repo().updateOrder(ctx.companyId, order.id, { completed_at: completedAt, duration_minutes: duration, execution_minutes: execution });
    }
    const all = await repo().listOrders(ctx.companyId);
    const done = all.filter((o) => o.status === "concluida" && o.duration_minutes != null);
    const avgH = done.length ? done.reduce((a, o) => a + (o.duration_minutes ?? 0), 0) / done.length / 60 : 0;
    const onTime = order.due_at ? new Date(completedAt) <= new Date(order.due_at) : null;
    const h = Math.floor(duration / 60), m = duration % 60;
    await logHistory(ctx.companyId, order, "conclusao",
      `Ordem concluída em ${h}h${String(m).padStart(2, "0")} desde a abertura${execution != null ? ` (execução: ${Math.round(execution)} min)` : ""}${onTime === null ? "" : onTime ? ", dentro do prazo" : ", fora do prazo"}. Indicadores atualizados: ${done.length} concluídas, média ${avgH.toFixed(1)}h.`,
      actor(ctx), { duration_minutes: duration, execution_minutes: execution, on_time: onTime, total_concluidas: done.length, media_horas: Number(avgH.toFixed(2)) });
    return {
      summary: `Duração registrada (${h}h${String(m).padStart(2, "0")}); indicadores atualizados.`,
      next: [{ type: "client.notify", companyId: ctx.companyId, orderId: order.id, key: `client.notify:${order.id}:concluida`, payload: { template: "servico_concluido" } }],
    };
  },

  /** 08 — Tratamento de erros */
  async tratamento_erros(ctx) {
    const order = ctx.orderId ? await repo().getOrder(ctx.companyId, ctx.orderId) : null;
    const wf = String(ctx.payload.workflow ?? "desconhecido");
    const err = String(ctx.payload.error ?? "erro desconhecido");
    await logHistory(ctx.companyId, order, "erro", `Falha no workflow "${wf}": ${err}`, actor(ctx), {
      failed_execution_id: ctx.payload.failed_execution_id, workflow: wf,
    });
    if (order) {
      await notify({
        companyId: ctx.companyId, order, recipientType: "gestor", recipientName: "Gestão", template: "falha_automacao_gestor",
        message: renderMessage("falha_automacao_gestor", { order, name: "Gestão", extra: `${wf} — ${err}` }),
      });
    }
    return { summary: `Erro registrado e gestor alertado (workflow ${wf}).` };
  },
};
