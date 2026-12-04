import { NextResponse } from "next/server";
import { repo } from "@/lib/data";
import { handler, requireSession } from "@/lib/api";
import { WORKFLOWS } from "@/lib/automation/workflows";
import { orchestratorMode } from "@/lib/automation/engine";

export const dynamic = "force-dynamic";
export const GET = handler(async () => {
  const s = await requireSession();
  const executions = await repo().listExecutions(s.companyId, { limit: 1000 });
  const workflows = WORKFLOWS.map((w) => {
    const mine = executions.filter((e) => e.workflow_key === w.key);
    const last = mine[0] ?? null;
    return {
      ...w,
      total: mine.length,
      sucesso: mine.filter((e) => e.status === "sucesso").length,
      falhas: mine.filter((e) => e.status === "falhou").length,
      duplicados: mine.filter((e) => e.status === "duplicado").length,
      last_execution: last,
      errors: mine.filter((e) => e.status === "falhou").slice(0, 5),
    };
  });
  return NextResponse.json({ mode: orchestratorMode(), workflows, executions: executions.slice(0, 300) });
});
