import { NextResponse } from "next/server";
import { repo } from "@/lib/data";
import { handler, requireSession } from "@/lib/api";

export const dynamic = "force-dynamic";
export const GET = handler(async () => {
  const s = await requireSession();
  return NextResponse.json({ history: await repo().listHistory(s.companyId, { limit: 1000 }) });
});
