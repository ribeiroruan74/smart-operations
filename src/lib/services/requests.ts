import "server-only";
import { z } from "zod";
import { promises as fs } from "fs";
import path from "path";
import { PRIORITIES, SERVICE_TYPES } from "@/config/domain";
import { repo, ConflictError } from "@/lib/data";
import { env } from "@/lib/env";
import { logHistory } from "@/lib/history";
import type { Attachment, ServiceOrder, ServiceRequest } from "@/lib/types";
import { generateProtocol, nowIso, uid } from "@/lib/utils";
import { supabaseUpload } from "@/lib/data/supabase";
import type { AutomationEvent } from "@/lib/automation/engine";

export const RequestSchema = z.object({
  name: z.string().trim().min(3, "Informe o nome completo").max(120),
  phone: z.string().trim().regex(/^[\d\s()+-]{10,20}$/, "Telefone inválido"),
  email: z.string().trim().email("E-mail inválido").max(160),
  company: z.string().trim().max(120).optional().default(""),
  service_type: z.enum(SERVICE_TYPES as [string, ...string[]], { errorMap: () => ({ message: "Selecione o tipo de serviço" }) }),
  description: z.string().trim().min(15, "Descreva o problema (mín. 15 caracteres)").max(3000),
  address: z.string().trim().min(8, "Informe o endereço").max(300),
  urgency: z.enum(PRIORITIES),
});
export type RequestInput = z.infer<typeof RequestSchema>;

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_FILES = 3;
const MAX_SIZE = 5 * 1024 * 1024;

export function validateFiles(files: File[]) {
  if (files.length > MAX_FILES) return `Máximo de ${MAX_FILES} anexos`;
  for (const f of files) {
    if (!ALLOWED_MIME.includes(f.type)) return `Tipo de arquivo não permitido: ${f.name}`;
    if (f.size > MAX_SIZE) return `Arquivo acima de 5 MB: ${f.name}`;
  }
  return null;
}

async function storeFiles(companyId: string, files: File[]): Promise<Attachment[]> {
  const out: Attachment[] = [];
  for (const f of files) {
    const id = uid();
    const ext = f.type === "application/pdf" ? "pdf" : f.type.split("/")[1];
    const key = `${companyId}/${id}.${ext}`;
    const bytes = await f.arrayBuffer();
    if (env.dataProvider() === "supabase") {
      await supabaseUpload(key, bytes, f.type);
    } else {
      const dir = path.join(env.dataDir(), "uploads", companyId);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, `${id}.${ext}`), Buffer.from(bytes));
    }
    out.push({ id, name: f.name.replace(/[^\w.\- ]/g, "_").slice(0, 100), mime: f.type, size: f.size, path: key });
  }
  return out;
}

/**
 * ETAPA 01 — Recebimento: cria cliente, solicitação, ordem (status Recebida),
 * protocolo único, registro de data/hora e o evento que aciona o workflow.
 */
export async function createServiceRequest(
  companyId: string,
  input: RequestInput,
  files: File[],
  source: ServiceRequest["source"] = "formulario",
): Promise<{ order: ServiceOrder; events: AutomationEvent[] }> {
  const client = await repo().upsertClient(companyId, {
    name: input.name, email: input.email, phone: input.phone, company_name: input.company || null,
  });
  const attachments = await storeFiles(companyId, files);

  let request: ServiceRequest | null = null;
  for (let i = 0; i < 5 && !request; i++) {
    try {
      request = await repo().createRequest({
        id: uid(), company_id: companyId, client_id: client.id, protocol: generateProtocol(), service_type: input.service_type,
        description: input.description, address: input.address, urgency: input.urgency, attachments, source, created_at: nowIso(),
      });
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e; // colisão de protocolo: gera outro
    }
  }
  if (!request) throw new Error("Não foi possível gerar protocolo único");

  const order = await repo().createOrder({
    id: uid(), company_id: companyId, request_id: request.id, client_id: client.id, protocol: request.protocol,
    title: `${input.service_type} — ${input.company || input.name}`, description: input.description, category: null,
    priority: input.urgency, status: "recebida", assigned_professional_id: null, suggested_professional_id: null,
    classification: null, requires_review: true, due_at: null, scheduled_for: null, started_at: null, completed_at: null,
    cancelled_at: null, duration_minutes: null, execution_minutes: null, version: 1, created_at: request.created_at, updated_at: request.created_at,
  });

  await logHistory(companyId, order, "solicitacao",
    `Solicitação registrada com protocolo ${order.protocol}${attachments.length ? ` e ${attachments.length} anexo(s)` : ""}.`,
    source === "demo" ? "Teste de demonstração" : "Formulário público", { source, attachments: attachments.length });

  return {
    order,
    events: [{ type: "request.created", companyId, orderId: order.id, key: `request.created:${order.id}` }],
  };
}
