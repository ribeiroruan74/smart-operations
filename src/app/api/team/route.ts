import { NextResponse } from "next/server";
import { repo } from "@/lib/data";
import { handler, requireSession } from "@/lib/api";
import { teamWithStats } from "@/lib/services/metrics";
import { withRelations } from "@/lib/services/orders";

export const dynamic = "force-dynamic";
export const GET = handler(async () => {
  const s = await requireSession();
  const [team, categories, orders] = await Promise.all([
    teamWithStats(s.companyId), repo().listCategories(s.companyId), repo().listOrders(s.companyId),
  ]);
  const active = orders.filter((o) => o.status !== "concluida" && o.status !== "cancelada");
  return NextResponse.json({ team, categories, orders: await withRelations(s.companyId, active) });
});
