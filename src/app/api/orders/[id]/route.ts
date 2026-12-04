import { NextResponse } from "next/server";
import { z } from "zod";
import { STATUSES } from "@/config/domain";
import { repo } from "@/lib/data";
import { handler, HttpError, requireSession, runAfter } from "@/lib/api";
import { approveTriage, assignProfessional, changeStatus, withRelations } from "@/lib/services/orders";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const s = await requireSession();
  const { id } = await ctx.params;
  const order = await repo().getOrder(s.companyId, id);
  if (!order) throw new HttpError(404, "Ordem não encontrada");
  const [[full], history, notifications, executions, team, categories] = await Promise.all([
    withRelations(s.companyId, [order]),
    repo().listHistory(s.companyId, { orderId: order.id }),
    repo().listNotifications(s.companyId, { orderId: order.id }),
    repo().listExecutions(s.companyId, { orderId: order.id }),
    repo().listProfessionals(s.companyId),
    repo().listCategories(s.companyId),
  ]);
  // anexos: nunca expor o caminho interno
  if (full.request) full.request = { ...full.request, attachments: full.request.attachments.map((a) => ({ ...a, path: "" })) };
  return NextResponse.json({ order: full, history, notifications, executions, team, categories });
});

const Patch = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), status: z.enum(STATUSES), note: z.string().max(500).optional(), scheduled_for: z.string().datetime().nullable().optional(), version: z.number().int().optional() }),
  z.object({ action: z.literal("assign"), professional_id: z.string().min(1), version: z.number().int().optional() }),
  z.object({ action: z.literal("approve"), professional_id: z.string().min(1), scheduled_for: z.string().datetime().nullable().optional() }),
]);

export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  const s = await requireSession();
  const { id } = await ctx.params;
  const body = Patch.parse(await req.json());
  const r =
    body.action === "status"
      ? await changeStatus(s, id, body.status, { expectedVersion: body.version, note: body.note, scheduledFor: body.scheduled_for ?? null })
      : body.action === "assign"
        ? await assignProfessional(s, id, body.professional_id, { expectedVersion: body.version })
        : await approveTriage(s, id, body.professional_id, body.scheduled_for ?? null);
  runAfter(r.events);
  return NextResponse.json({ order: r.order, triggered: r.events.map((e) => e.type) });
});
