import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { repo } from "@/lib/data";
import { handler, HttpError, requireSession } from "@/lib/api";
import { supabaseDownload } from "@/lib/data/supabase";

/** Anexos só são servidos a usuários autenticados da mesma empresa. */
export const GET = handler(async (_req: Request, ctx: { params: Promise<{ orderId: string; attId: string }> }) => {
  const s = await requireSession();
  const { orderId, attId } = await ctx.params;
  const order = await repo().getOrder(s.companyId, orderId);
  if (!order) throw new HttpError(404, "Não encontrado");
  const reqRow = await repo().getRequest(s.companyId, order.request_id);
  const att = reqRow?.attachments.find((a) => a.id === attId);
  if (!att) throw new HttpError(404, "Não encontrado");
  // O arquivo passa pelo servidor: o bucket continua privado e a URL interna nunca é exposta.
  const data = env.dataProvider() === "supabase"
    ? await supabaseDownload(att.path)
    : await fs.readFile(path.join(env.dataDir(), "uploads", att.path));
  return new NextResponse(data, { headers: { "Content-Type": att.mime, "Content-Disposition": `inline; filename="${att.name}"`, "Cache-Control": "private, max-age=60" } });
});
