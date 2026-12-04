import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { repo } from "@/lib/data";
import { handler, requireSession } from "@/lib/api";

export const POST = handler(async () => {
  await requireSession();
  if (env.dataProvider() !== "local" || !repo().resetDemo) return NextResponse.json({ error: "Disponível apenas no modo demonstração." }, { status: 403 });
  await repo().resetDemo!();
  return NextResponse.json({ ok: true });
});
