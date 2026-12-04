import "server-only";
import { createHmac } from "crypto";
import { env } from "@/lib/env";
import { repo } from "@/lib/data";
import type { WorkflowExecution } from "@/lib/types";
import { nowIso, safeError, sleep, uid } from "@/lib/utils";
import { workflowByEvent, workflowByKey, type EventType } from "./workflows";
import { ACTIONS, FatalError } from "./actions";

export interface AutomationEvent {
  type: EventType;
  companyId: string;
  orderId: string | null;
  /** Chave de idempotência: o mesmo evento nunca é processado duas vezes. */
  key: string;
  payload?: Record<string, unknown>;
}

const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [0, 400, 1200];

export function orchestratorMode(): "local" | "n8n" {
  return env.n8nBaseUrl() ? "n8n" : "local";
}

/**
 * Ponto único de disparo de automações.
 * - Modo local: o motor interno executa o workflow (com retentativas) e encadeia os próximos.
 * - Modo n8n: envia o evento ao webhook do workflow; o n8n chama /api/internal/actions.
 */
export async function emit(ev: AutomationEvent, forceLocal = false): Promise<WorkflowExecution | null> {
  const wf = workflowByEvent(ev.type);
  if (!wf) throw new Error(`Evento sem workflow: ${ev.type}`);
  const mode = forceLocal ? "local" : orchestratorMode();
  const order = ev.orderId ? await repo().getOrder(ev.companyId, ev.orderId) : null;

  const exec: WorkflowExecution = {
    id: uid(), company_id: ev.companyId, workflow_key: wf.key, event_type: ev.type, event_key: ev.key,
    order_id: ev.orderId, protocol: order?.protocol ?? null, payload: ev.payload ?? {}, mode, status: "em_execucao", attempts: 0,
    action_summary: null, error: null, started_at: nowIso(), finished_at: null, duration_ms: null,
  };
  const { created, execution } = await repo().startExecution(exec);
  if (!created) {
    // Prevenção de duplicidade: registra a tentativa ignorada, sem reprocessar.
    await repo().startExecution({
      ...exec, id: uid(), event_key: `${ev.key}#duplicado-${Date.now()}`, status: "duplicado",
      action_summary: `Evento duplicado ignorado (original: ${execution.status})`, finished_at: nowIso(), duration_ms: 0,
    });
    return execution;
  }

  if (mode === "n8n") return dispatchToN8n(execution, ev, wf.path);
  return runLocal(execution, ev);
}

async function runLocal(exec: WorkflowExecution, ev: AutomationEvent): Promise<WorkflowExecution> {
  const action = ACTIONS[exec.workflow_key as keyof typeof ACTIONS];
  const t0 = Date.now();
  let lastErr: unknown = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (BACKOFF_MS[attempt - 1]) await sleep(BACKOFF_MS[attempt - 1]);
    try {
      const result = await action({ companyId: ev.companyId, orderId: ev.orderId, payload: ev.payload ?? {}, executionId: exec.id, mode: "local" });
      const done = await repo().updateExecution(ev.companyId, exec.id, {
        status: "sucesso", attempts: attempt, action_summary: result.summary, error: null,
        finished_at: nowIso(), duration_ms: Date.now() - t0,
      });
      for (const next of result.next ?? []) await emit(next);
      return done;
    } catch (e) {
      lastErr = e;
      await repo().updateExecution(ev.companyId, exec.id, { attempts: attempt, error: safeError(e) });
      if (e instanceof FatalError) break; // erro não recuperável: não adianta tentar de novo
    }
  }

  const failed = await repo().updateExecution(ev.companyId, exec.id, {
    status: "falhou", error: safeError(lastErr), finished_at: nowIso(), duration_ms: Date.now() - t0,
  });
  await handleFailure(failed, safeError(lastErr));
  return failed;
}

/** Aciona o workflow 08 (tratamento de erros). Nunca entra em loop. */
export async function handleFailure(failed: WorkflowExecution, message: string) {
  if (failed.workflow_key === "tratamento_erros") return;
  await emit(
    {
      type: "automation.failed", companyId: failed.company_id, orderId: failed.order_id,
      key: `automation.failed:${failed.id}:${failed.attempts}`,
      payload: { failed_execution_id: failed.id, workflow: failed.workflow_key, error: message },
    },
    // Se o n8n estiver fora do ar, o erro precisa ser registrado mesmo assim.
    orchestratorMode() === "n8n" && failed.mode === "n8n" && /n8n/i.test(message),
  );
}

export function signBody(ts: string, body: string) {
  return "sha256=" + createHmac("sha256", env.n8nSecret()).update(`${ts}.${body}`).digest("hex");
}

async function dispatchToN8n(exec: WorkflowExecution, ev: AutomationEvent, path: string) {
  const url = `${env.n8nBaseUrl()}/${path}`;
  const body = JSON.stringify({
    execution_id: exec.id, workflow: exec.workflow_key, event_type: ev.type, event_key: ev.key,
    company_id: ev.companyId, order_id: ev.orderId, payload: ev.payload ?? {},
    callback_url: `${env.appUrl()}/api/internal/actions`, error_callback_url: `${env.appUrl()}/api/webhooks/n8n`,
    sent_at: nowIso(),
  });
  const t0 = Date.now();
  let lastErr = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (BACKOFF_MS[attempt - 1]) await sleep(BACKOFF_MS[attempt - 1]);
    try {
      const ts = String(Date.now());
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json", "x-modus-token": env.n8nSecret(),
          "x-modus-timestamp": ts, "x-modus-signature": signBody(ts, body), "x-idempotency-key": ev.key,
        },
        body, signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        return repo().updateExecution(ev.companyId, exec.id, {
          action_summary: `Evento entregue ao n8n (entrega ${attempt}/${MAX_ATTEMPTS}) — aguardando execução do workflow`,
        });
      }
      lastErr = `n8n respondeu HTTP ${res.status}`;
      if (res.status >= 400 && res.status < 500 && res.status !== 429) break;
    } catch (e) {
      lastErr = `n8n inacessível: ${safeError(e)}`;
    }
  }
  const failed = await repo().updateExecution(ev.companyId, exec.id, {
    status: "falhou", attempts: MAX_ATTEMPTS, error: lastErr, finished_at: nowIso(), duration_ms: Date.now() - t0,
  });
  await handleFailure(failed, lastErr);
  return failed;
}

/**
 * Executa a ação de um workflow a pedido do n8n (modo n8n).
 * Idempotente: se a execução já terminou com sucesso, não repete.
 * O payload usado é o gravado na execução (o n8n não consegue injetar dados).
 */
export async function completeN8nAction(companyId: string, executionId: string) {
  const exec = await repo().getExecution(companyId, executionId);
  if (!exec) throw new FatalError("Execução não encontrada");
  if (exec.status === "sucesso" || exec.status === "falhou")
    return { duplicate: true, fatal: false, summary: exec.action_summary ?? exec.error, next: [] as string[] };
  const action = ACTIONS[exec.workflow_key as keyof typeof ACTIONS];
  const t0 = new Date(exec.started_at).getTime();
  try {
    const result = await action({ companyId, orderId: exec.order_id, payload: exec.payload ?? {}, executionId: exec.id, mode: "n8n" });
    await repo().updateExecution(companyId, exec.id, {
      status: "sucesso", attempts: exec.attempts + 1, action_summary: result.summary, error: null,
      finished_at: nowIso(), duration_ms: Date.now() - t0,
    });
    for (const next of result.next ?? []) await emit(next);
    return { duplicate: false, fatal: false, summary: result.summary, next: (result.next ?? []).map((n) => n.type) };
  } catch (e) {
    if (e instanceof FatalError) {
      // Erro não recuperável: encerra agora e avisa o n8n para NÃO retentar.
      const failed = await repo().updateExecution(companyId, exec.id, {
        status: "falhou", attempts: exec.attempts + 1, error: safeError(e), finished_at: nowIso(), duration_ms: Date.now() - t0,
      });
      await handleFailure(failed, safeError(e));
      return { duplicate: false, fatal: true, summary: safeError(e), next: [] as string[] };
    }
    // Mantém "em_execucao" para o n8n poder retentar; o erro final chega pelo workflow 08.
    await repo().updateExecution(companyId, exec.id, { attempts: exec.attempts + 1, error: safeError(e) });
    throw e;
  }
}

/** Marca uma execução do n8n como falha definitiva (chamado pelo Error Trigger do n8n). */
export async function failN8nExecution(companyId: string, executionId: string, message: string) {
  const exec = await repo().getExecution(companyId, executionId);
  if (!exec || exec.status === "sucesso" || exec.status === "falhou") return exec;
  const failed = await repo().updateExecution(companyId, executionId, {
    status: "falhou", error: message.slice(0, 500), finished_at: nowIso(),
    duration_ms: Date.now() - new Date(exec.started_at).getTime(),
  });
  await handleFailure(failed, message);
  return failed;
}

/** Reexecução manual de uma execução que falhou (nova tentativa rastreável). */
export async function retryExecution(companyId: string, executionId: string) {
  const exec = await repo().getExecution(companyId, executionId);
  if (!exec) throw new FatalError("Execução não encontrada");
  if (exec.status !== "falhou") throw new FatalError("Só é possível reexecutar execuções com falha");
  const wf = workflowByKey(exec.workflow_key)!;
  const retryNumber = (exec.event_key.match(/#retry-(\d+)$/)?.[1] ?? "0");
  const baseKey = exec.event_key.replace(/#retry-\d+$/, "");
  return emit({
    type: wf.event, companyId, orderId: exec.order_id,
    key: `${baseKey}#retry-${Number(retryNumber) + 1}`,
    payload: exec.payload ?? {},
  });
}
