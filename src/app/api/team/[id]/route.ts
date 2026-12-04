import { NextResponse } from "next/server";
import { z } from "zod";
import { AVAILABILITY } from "@/config/domain";
import { repo } from "@/lib/data";
import { handler, requireSession } from "@/lib/api";
import { logHistory } from "@/lib/history";

const Patch = z.object({
  availability: z.enum(AVAILABILITY).optional(),
  status: z.enum(["ativo", "inativo"]).optional(),
  max_concurrent: z.number().int().min(1).max(20).optional(),
});

export const PATCH = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const s = await requireSession();
  const { id } = await ctx.params;
  const patch = Patch.parse(await req.json());
  const p = await repo().updateProfessional(s.companyId, id, patch);
  await logHistory(s.companyId, null, "sistema", `Equipe: ${p.name} atualizado(a) (${Object.entries(patch).map(([k, v]) => `${k}=${v}`).join(", ")}).`, s.name);
  return NextResponse.json({ professional: p });
});
