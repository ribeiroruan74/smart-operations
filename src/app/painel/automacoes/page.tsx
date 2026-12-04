"use client";
import Link from "next/link";
import { useState } from "react";
import { RotateCcw, Zap, ArrowRight, Bug } from "lucide-react";
import { Button, ExecStatus, ModeBadge, PageHeader, Skeleton, apiSend, cn, fmtDate, timeAgo, useApi, useToast, Modal } from "@/components/ui";
import type { WorkflowExecution } from "@/lib/types";

type WF = {
  key: string; n: number; name: string; event: string; path: string; trigger: string; action: string;
  total: number; sucesso: number; falhas: number; duplicados: number; last_execution: WorkflowExecution | null; errors: WorkflowExecution[];
};
type Data = { mode: "local" | "n8n"; workflows: WF[]; executions: WorkflowExecution[] };

export default function Automations() {
  const { data, reload } = useApi<Data>("/api/automations", { poll: 4000 });
  const toast = useToast();
  const [fWf, setFWf] = useState("");
  const [fSt, setFSt] = useState("");
  const [sel, setSel] = useState<WorkflowExecution | null>(null);
  const [busy, setBusy] = useState(false);

  const retry = async (id: string) => {
    try { const r = await apiSend<{ execution: WorkflowExecution }>("/api/automations/retry", "POST", { execution_id: id }); toast(r.execution.status === "falhou" ? "err" : "ok", `Reexecução: ${r.execution.status}`); reload(); }
    catch (e) { toast("err", (e as Error).message); }
  };
  const errorTest = async () => {
    setBusy(true);
    try { await apiSend("/api/demo/error-test", "POST"); toast("info", "Falha real provocada: veja o workflow 08 registrar o erro."); setTimeout(reload, 600); }
    catch (e) { toast("err", (e as Error).message); } finally { setBusy(false); }
  };

  const rows = (data?.executions ?? []).filter((e) => (!fWf || e.workflow_key === fWf) && (!fSt || e.status === fSt));

  return (
    <div className="animate-fade-in">
      <PageHeader title="Automações" subtitle={data ? (data.mode === "n8n" ? "Orquestração via n8n (execução real nos seus workflows)." : "Orquestração pelo motor interno — mesmos 8 workflows exportados para n8n.") : ""}
        actions={<><Button onClick={errorTest} loading={busy}><Bug size={14} /> Testar tratamento de erros</Button></>} />

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {!data && Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-44" />)}
        {data?.workflows.map((w) => {
          const last = w.last_execution;
          return (
            <button key={w.key} onClick={() => setFWf(fWf === w.key ? "" : w.key)} className={cn("card p-4 text-left transition hover:border-graphite/40", fWf === w.key && "!border-carbon ring-2 ring-lime/50")}>
              <div className="flex items-center justify-between">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-carbon text-[11px] font-semibold text-lime">{String(w.n).padStart(2, "0")}</span>
                {last ? <ExecStatus status={last.status} /> : <span className="text-[11px] text-graphite">sem execuções</span>}
              </div>
              <div className="mt-2.5 text-sm font-semibold">{w.name.replace(/^\d+ · /, "")}</div>
              <div className="mt-2 space-y-1 text-[11px] text-graphite">
                <div className="flex gap-1"><Zap size={11} className="mt-0.5 shrink-0" /> {w.trigger}</div>
                <div className="flex gap-1"><ArrowRight size={11} className="mt-0.5 shrink-0" /> {w.action}</div>
              </div>
              <div className="mt-3 flex items-center gap-3 border-t border-line pt-2.5 text-[11px]">
                <span className="tabular-nums"><b>{w.sucesso}</b> ok</span>
                <span className={cn("tabular-nums", w.falhas > 0 && "text-red-700")}><b>{w.falhas}</b> falhas</span>
                {w.duplicados > 0 && <span className="tabular-nums text-graphite">{w.duplicados} dup.</span>}
                <span className="ml-auto text-graphite">{last ? timeAgo(last.started_at) : "—"}</span>
              </div>
              <div className="mt-1 font-mono text-[10px] text-graphite/70">{w.key === "tratamento_erros" ? "n8n Error Trigger" : `webhook /${w.path}`}</div>
            </button>
          );
        })}
      </div>

      <section className="card mt-6">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <h2 className="mr-auto px-1 text-sm font-semibold">Eventos executados</h2>
          <select className="input !h-8 !w-auto !py-0 !text-xs" value={fWf} onChange={(e) => setFWf(e.target.value)}>
            <option value="">Todos os workflows</option>
            {data?.workflows.map((w) => <option key={w.key} value={w.key}>{w.name}</option>)}
          </select>
          <select className="input !h-8 !w-auto !py-0 !text-xs" value={fSt} onChange={(e) => setFSt(e.target.value)}>
            <option value="">Todos os status</option>
            <option value="sucesso">Sucesso</option><option value="falhou">Falhou</option><option value="em_execucao">Em execução</option><option value="duplicado">Duplicado</option>
          </select>
        </div>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[1040px] text-sm">
            <thead className="bg-soft/60 text-xs text-graphite">
              <tr><th className="px-3 py-2 text-left font-medium">Início</th><th className="px-3 py-2 text-left font-medium">Workflow</th><th className="px-3 py-2 text-left font-medium">Modo</th><th className="px-3 py-2 text-left font-medium">Ordem</th><th className="px-3 py-2 text-left font-medium">Resultado</th><th className="px-3 py-2 text-left font-medium">Status</th><th className="px-3 py-2 text-right font-medium">Tent.</th><th className="px-3 py-2 text-right font-medium">Duração</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className="cursor-pointer border-t border-line/70 hover:bg-soft/60" onClick={() => setSel(e)}>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-graphite">{fmtDate(e.started_at)}</td>
                  <td className="px-3 py-2 text-xs font-medium">{data?.workflows.find((w) => w.key === e.workflow_key)?.name ?? e.workflow_key}</td>
                  <td className="whitespace-nowrap px-3 py-2"><ModeBadge mode={e.mode} /></td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">{e.order_id && e.protocol ? <Link onClick={(ev) => ev.stopPropagation()} href={`/painel/ordens/${e.order_id}`} className="hover:underline">{e.protocol}</Link> : "—"}</td>
                  <td className={cn("max-w-[340px] truncate px-3 py-2 text-xs", e.status === "falhou" && "text-red-700")}>{e.status === "falhou" ? e.error : e.action_summary}</td>
                  <td className="px-3 py-2"><ExecStatus status={e.status} /></td>
                  <td className="px-3 py-2 text-right text-xs tabular-nums">{e.attempts}</td>
                  <td className="px-3 py-2 text-right text-xs tabular-nums text-graphite">{e.duration_ms != null ? `${e.duration_ms} ms` : "…"}</td>
                  <td className="px-3 py-2 text-right">{e.status === "falhou" && <Button size="sm" onClick={(ev) => { ev.stopPropagation(); retry(e.id); }}><RotateCcw size={12} /> Reexecutar</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && !rows.length && <p className="p-8 text-center text-sm text-graphite">Nenhum evento. Use “Nova solicitação de teste” no topo para acionar os workflows.</p>}
        </div>
      </section>

      <Modal open={!!sel} onClose={() => setSel(null)} title="Detalhes da execução" width="max-w-xl">
        {sel && (
          <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2 text-xs">
            <dt className="text-graphite">ID</dt><dd className="break-all font-mono">{sel.id}</dd>
            <dt className="text-graphite">Workflow</dt><dd>{sel.workflow_key}</dd>
            <dt className="text-graphite">Evento</dt><dd className="font-mono">{sel.event_type}</dd>
            <dt className="text-graphite">Chave de idempotência</dt><dd className="break-all font-mono">{sel.event_key}</dd>
            <dt className="text-graphite">Modo</dt><dd><ModeBadge mode={sel.mode} /></dd>
            <dt className="text-graphite">Status</dt><dd><ExecStatus status={sel.status} /></dd>
            <dt className="text-graphite">Tentativas</dt><dd>{sel.attempts}</dd>
            <dt className="text-graphite">Início / fim</dt><dd>{fmtDate(sel.started_at)} → {fmtDate(sel.finished_at)}</dd>
            <dt className="text-graphite">Resumo</dt><dd>{sel.action_summary ?? "—"}</dd>
            <dt className="text-graphite">Erro</dt><dd className="text-red-700">{sel.error ?? "—"}</dd>
            <dt className="text-graphite">Payload técnico</dt><dd><pre className="overflow-x-auto rounded bg-soft p-2 font-mono text-[11px]">{JSON.stringify(sel.payload, null, 2)}</pre></dd>
          </dl>
        )}
      </Modal>
    </div>
  );
}
