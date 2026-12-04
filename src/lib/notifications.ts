import "server-only";
import { env } from "@/lib/env";
import { repo } from "@/lib/data";
import type { Notification, ServiceOrder } from "@/lib/types";
import { maskPhone, normalizePhone, nowIso, safeError, uid } from "@/lib/utils";
import { STATUS_LABEL } from "@/config/domain";

export type Template =
  | "solicitacao_recebida"
  | "nova_solicitacao_gestor"
  | "triagem_pendente_gestor"
  | "ordem_atribuida"
  | "servico_agendado"
  | "servico_iniciado"
  | "aguardando_material"
  | "servico_concluido"
  | "ordem_cancelada"
  | "falha_automacao_gestor";

export const TEMPLATE_LABEL: Record<Template, string> = {
  solicitacao_recebida: "Nova solicitação recebida",
  nova_solicitacao_gestor: "Nova solicitação (gestor)",
  triagem_pendente_gestor: "Triagem aguardando aprovação",
  ordem_atribuida: "Ordem atribuída",
  servico_agendado: "Serviço agendado",
  servico_iniciado: "Serviço iniciado",
  aguardando_material: "Aguardando material",
  servico_concluido: "Serviço concluído",
  ordem_cancelada: "Ordem cancelada",
  falha_automacao_gestor: "Falha de automação",
};

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Recife" }) : "a definir";

export function renderMessage(t: Template, ctx: { order: ServiceOrder; name: string; professional?: string | null; extra?: string }) {
  const first = ctx.name.split(" ")[0];
  const p = ctx.order.protocol;
  switch (t) {
    case "solicitacao_recebida":
      return `Olá ${first}! Recebemos sua solicitação de serviço. Protocolo: ${p}. Nossa equipe já está analisando e você será avisado(a) a cada etapa. — NEXO Serviços`;
    case "nova_solicitacao_gestor":
      return `Nova solicitação ${p} recebida: ${ctx.order.title}.`;
    case "triagem_pendente_gestor":
      return `Triagem automática da ${p} concluída. Revise a classificação e aprove a atribuição${ctx.professional ? ` (sugerido: ${ctx.professional})` : ""}.`;
    case "ordem_atribuida":
      return `Olá ${first}, a ordem ${p} foi atribuída a você. ${ctx.order.title}. Prioridade: ${ctx.order.priority}. Prazo: ${fmt(ctx.order.due_at)}.`;
    case "servico_agendado":
      return `Olá ${first}! Seu atendimento ${p} foi agendado para ${fmt(ctx.order.scheduled_for)}${ctx.professional ? ` com ${ctx.professional}` : ""}.`;
    case "servico_iniciado":
      return `Olá ${first}! ${ctx.professional ?? "Nosso técnico"} iniciou o atendimento da solicitação ${p}.`;
    case "aguardando_material":
      return `Olá ${first}! O atendimento ${p} está aguardando a chegada de material. Avisaremos assim que for retomado.`;
    case "servico_concluido":
      return `Olá ${first}! O serviço ${p} foi concluído. Obrigado por confiar na NEXO Serviços. Qualquer dúvida, responda esta mensagem.`;
    case "ordem_cancelada":
      return `Olá ${first}. A solicitação ${p} foi cancelada.${ctx.extra ? " Motivo: " + ctx.extra : ""}`;
    case "falha_automacao_gestor":
      return `Falha em automação na ordem ${p}: ${ctx.extra ?? "erro desconhecido"}.`;
  }
}

export const STATUS_TEMPLATE: Partial<Record<ServiceOrder["status"], Template>> = {
  agendada: "servico_agendado",
  em_execucao: "servico_iniciado",
  aguardando_material: "aguardando_material",
  concluida: "servico_concluido",
  cancelada: "ordem_cancelada",
};

/** Envio real via WhatsApp Cloud API. Só é chamado quando env.whatsappEnabled(). */
async function sendWhatsApp(to: string, message: string) {
  const url = `https://graph.facebook.com/${env.whatsappVersion()}/${env.whatsappPhoneId()}/messages`;
  const tpl = env.whatsappTemplate();
  const body = tpl
    ? {
        messaging_product: "whatsapp", to, type: "template",
        template: { name: tpl, language: { code: env.whatsappTemplateLang() }, components: [{ type: "body", parameters: [{ type: "text", text: message.slice(0, 1000) }] }] },
      }
    : { messaging_product: "whatsapp", to, type: "text", text: { body: message } };
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.whatsappToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`WhatsApp HTTP ${res.status}: ${data?.error?.message ?? "erro"}`);
  return (data?.messages?.[0]?.id as string) ?? null;
}

/**
 * Registra (e, se habilitado, envia) uma notificação. Retorna a notificação gravada.
 * Falhas de envio real são registradas como "falhou" e LANÇAM erro para o motor
 * de automação tratar (retentativa / workflow de erros) — nunca viram "enviada".
 */
export async function notify(args: {
  companyId: string;
  order: ServiceOrder;
  recipientType: Notification["recipient_type"];
  recipientName: string;
  phone?: string | null;
  template: Template;
  message: string;
}): Promise<Notification> {
  const base: Notification = {
    id: uid(), company_id: args.companyId, order_id: args.order.id, recipient_type: args.recipientType,
    recipient_name: args.recipientName, recipient_contact_masked: maskPhone(args.phone), template: args.template,
    message: args.message, channel: args.recipientType === "gestor" ? "painel" : "whatsapp",
    mode: args.recipientType === "gestor" ? "interno" : env.whatsappEnabled() ? "real" : "simulado",
    status: args.recipientType === "gestor" ? "registrada" : env.whatsappEnabled() ? "enviada" : "simulada",
    provider_message_id: null, error: null, read: args.recipientType !== "gestor", created_at: nowIso(),
  };

  if (base.mode === "real") {
    if (!args.phone) {
      base.status = "falhou";
      base.error = "Destinatário sem telefone";
    } else {
      try {
        base.provider_message_id = await sendWhatsApp(normalizePhone(args.phone), args.message);
      } catch (e) {
        base.status = "falhou";
        base.error = safeError(e);
      }
    }
  }
  await repo().addNotification(base);
  if (base.status === "falhou") throw new Error(`Notificação não enviada: ${base.error}`);
  return base;
}

export function statusLabel(s: ServiceOrder["status"]) {
  return STATUS_LABEL[s];
}
