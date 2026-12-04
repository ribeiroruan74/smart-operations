import { NextResponse } from "next/server";
import { handler, requireSession } from "@/lib/api";
import { computeMetrics } from "@/lib/services/metrics";

export const dynamic = "force-dynamic";
export const GET = handler(async () => {
  const s = await requireSession();
  return NextResponse.json(await computeMetrics(s.companyId));
});
