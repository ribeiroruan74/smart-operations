import { NextResponse } from "next/server";
import { z } from "zod";
import { handler, requireSession } from "@/lib/api";
import { retryExecution } from "@/lib/automation/engine";
import { logHistory } from "@/lib/history";

export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  const { execution_id } = z.object({ execution_id: z.string().min(1) }).parse(await req.json());
  try {
    const exec = await retryExecution(s.companyId, execution_id);
    await logHistory(s.companyId, null, "sistema", `Reexecução manual do workflow ${exec?.workflow_key} solicitada por ${s.name} → ${exec?.status}.`, s.name);
    return NextResponse.json({ execution: exec });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
});
