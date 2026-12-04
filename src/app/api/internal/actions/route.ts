import { NextResponse } from "next/server";
import { z } from "zod";
import { handler, verifyN8nToken } from "@/lib/api";
import { completeN8nAction } from "@/lib/automation/engine";
import { safeError } from "@/lib/utils";

/**
 * Chamado pelos workflows do n8n para executar a etapa de negócio.
 * Protegido por x-modus-token. Idempotente por execution_id.
 */
const Body = z.object({ execution_id: z.string().min(1), company_id: z.string().min(1) });

export const POST = handler(async (req: Request) => {
  if (!verifyN8nToken(req)) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const { execution_id, company_id } = Body.parse(await req.json());
  try {
    const r = await completeN8nAction(company_id, execution_id);
    // fatal => 200 com ok:false: falha já registrada, o n8n não deve retentar
    return NextResponse.json({ ok: !r.fatal, ...r });
  } catch (e) {
    // 500 => o nó HTTP do n8n faz a retentativa configurada
    return NextResponse.json({ ok: false, error: safeError(e) }, { status: 500 });
  }
});
