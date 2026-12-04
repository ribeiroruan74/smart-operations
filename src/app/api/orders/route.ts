import { NextResponse } from "next/server";
import { repo } from "@/lib/data";
import { handler, requireSession } from "@/lib/api";
import { withRelations } from "@/lib/services/orders";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  const s = await requireSession();
  const orders = await withRelations(s.companyId, await repo().listOrders(s.companyId));
  const [team, categories] = await Promise.all([repo().listProfessionals(s.companyId), repo().listCategories(s.companyId)]);
  return NextResponse.json({ orders, team, categories });
});
