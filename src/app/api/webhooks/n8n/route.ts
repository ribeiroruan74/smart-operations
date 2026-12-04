import { NextResponse } from "next/server";
import { z } from "zod";
import { handler, verifyN8nToken } from "@/lib/api";
import { failN8nExecution } from "@/lib/automation/engine";
import { logHistory } from "@/lib/history";

/**
 * Callback de erro do n8n.
 * - Com execution_id (ramo de erro dos workflows 01–07): marca a execução como falha e aciona o tratamento de erros.
 * - Sem execution_id (Error Trigger do workflow 08): registra a falha genérica do n8n no histórico.
 */
const Body = z.object({
  type: z.literal("workflow_error"),
  execution_id: z.string().min(1).optional(),
  company_id: z.string().min(1),
  workflow_name: z.string().max(200).optional(),
  message: z.string().max(2000).default("Falha no n8n"),
  n8n_execution_id: z.union([z.string(), z.number()]).optional(),
});

export const POST = handler(async (req: Request) => {
  if (!verifyN8nToken(req)) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const b = Body.parse(await req.json());
  const ref = b.n8n_execution_id ? ` (execução n8n #${b.n8n_execution_id})` : "";
  if (b.execution_id) {
    const exec = await failN8nExecution(b.company_id, b.execution_id, `n8n: ${b.message}${ref}`);
    return NextResponse.json({ ok: true, status: exec?.status ?? "desconhecida" });
  }
  await logHistory(b.company_id, null, "erro", `Falha no n8n${b.workflow_name ? ` — ${b.workflow_name}` : ""}: ${b.message}${ref}`, "n8n");
  return NextResponse.json({ ok: true });
});
