import { NextResponse } from "next/server";
import { repo } from "@/lib/data";
import { handler, requireSession } from "@/lib/api";

export const dynamic = "force-dynamic";
export const GET = handler(async () => {
  const s = await requireSession();
  return NextResponse.json({ notifications: await repo().listNotifications(s.companyId, { limit: 300 }) });
});
export const POST = handler(async () => {
  const s = await requireSession();
  await repo().markNotificationsRead(s.companyId);
  return NextResponse.json({ ok: true });
});
