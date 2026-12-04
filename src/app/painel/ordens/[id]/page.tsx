"use client";
import Link from "next/link";
import { use, useEffect, useMemo, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Bot, Check, CircleDashed, FileText, MapPin, Mail, Phone, Building2, AlertTriangle, ShieldCheck, Clock, Loader2, X } from "lucide-react";
import {
  Button, ExecStatus, Modal, ModeBadge, PriorityBadge, Skeleton, StatusBadge, apiSend, cn, fmtDate, fmtDuration, timeAgo, useApi, useToast,
} from "@/components/ui";
import { PRIORITY_LABEL, STATUSES, STATUS_LABEL, type OrderStatus } from "@/config/domain";
import type { Category, HistoryEvent, Notification, OrderWithRelations, Professional, WorkflowExecution } from "@/lib/types";

type Data = { order: OrderWithRelations; history: HistoryEvent[]; notifications: Notification[]; executions: WorkflowExecution[]; team: Professional[]; categories: Category[] };

const PIPE = [
  { key: "recebimento", label: "Recebimento" },
  { key: "classificacao", label: "Classificação" },
  { key: "distribuicao", label: "Distribuição" },
  { key: "aprovacao", label: "Revisão humana" },
  { key: "agendada", label: "Agendada" },
  { key: "em_execucao", label: "Execução" },
  { key: "concluida", label: "Conclusão" },
];

const toLocalInput = (iso?: string | null) => {
  const d = iso ? new Date(iso) : new Date(Date.now() + 24 * 3600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Suspense><OrderDetail id={id} /></Suspense>;
}

function OrderDetail({ id }: { id: string }) {
  const tracking = useSearchParams().get("acompanhar") === "1";
  const { data, reload } = useApi<Data>(`/api/orders/${id}`, { poll: tracking ? 1500 : 5000 });
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [pro, setPro] = useState("");
  const [when, setWhen] = useState(toLocalInput());
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");

  const o = data?.order;
  useEffect(() => {
    if (o && !pro) setPro(o.assigned_professional_id ?? o.suggested_professional_id ?? "");
  }, [o, pro]);

  const execBy = useMemo(() => {
    const m: Record<string, WorkflowExecution> = {};
    for (const e of [...(data?.executions ?? [])].reverse()) if (e.status !== "duplicado") m[e.workflow_key] = e;
    return m;
  }, [data]);

  if (!data || !o) return <div className="space-y-3"><Skeleton className="h-10 w-72" /><Skeleton className="h-28" /><Skeleton className="h-64" /></div>;

  const cls = o.classification;
  const cat = data.categories.find((c) => c.slug === o.category);
  const final = o.status === "concluida" || o.status === "cancelada";
  const statusIdx = STATUSES.indexOf(o.status);

  const stepState = (k: string): "done" | "run" | "fail" | "wait" => {
    if (["recebimento", "classificacao", "distribuicao"].includes(k)) {
      const e = execBy[k];
      return !e ? "wait" : e.status === "sucesso" ? "done" : e.status === "falhou" ? "fail" : "run";
    }
    if (o.status === "cancelada") return "wait";
    if (k === "aprovacao") return o.assigned_professional_id && !o.requires_review ? "done" : o.status === "aguardando_aprovacao" ? "run" : "wait";
    const idx = STATUSES.indexOf(k as OrderStatus);
    if (k === "concluida") return o.status === "concluida" ? (execBy["conclusao"]?.status === "sucesso" ? "done" : "run") : "wait";
    return statusIdx > idx ? "done" : statusIdx === idx ? "run" : "wait";
  };

  const act = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      await apiSend(`/api/orders/${o.id}`, "PATCH", body);
      toast("ok", ok);
      reload();
    } catch (e) {
      toast("err", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const approve = () => act({ action: "approve", professional_id: pro, scheduled_for: new Date(when).toISOString() }, "Triagem aprovada. Ordem agendada e equipe notificada.");
  const setStatus = (s: OrderStatus, note?: string) => act({ action: "status", status: s, version: o.version, note }, `Status: ${STATUS_LABEL[s]}. Workflow disparado.`);

  const nextActions: { s: OrderStatus; label: string; primary?: boolean }[] =
    o.status === "agendada" ? [{ s: "em_execucao", label: "Iniciar execução", primary: true }]
    : o.status === "em_execucao" ? [{ s: "concluida", label: "Concluir ordem", primary: true }, { s: "aguardando_material", label: "Aguardando material" }]
    : o.status === "aguardando_material" ? [{ s: "em_execucao", label: "Retomar execução", primary: true }]
    : [];

  return (
    <div className="animate-fade-in">
      <Link href="/painel/ordens" className="mb-4 inline-flex items-center gap-1 text-xs text-graphite hover:text-ink"><ArrowLeft size={13} /> Ordens de serviço</Link>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-graphite">{o.protocol}</span>
            <StatusBadge status={o.status} />
            <PriorityBadge priority={o.priority} />
            {o.request?.source === "demo" && <ModeBadge mode="simulado" />}
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold">{o.title}</h1>
          <p className="mt-1 text-xs text-graphite">Aberta em {fmtDate(o.created_at)} · prazo {fmtDate(o.due_at)} {o.due_at && !final && new Date(o.due_at) < new Date() && <span className="ml-1 rounded bg-red-50 px-1 text-red-700">atrasada</span>}</p>
        </div>
        {!final && (
          <div className="flex flex-wrap gap-2">
            {nextActions.map((a) => <Button key={a.s} variant={a.primary ? "primary" : "outline"} loading={busy} onClick={() => setStatus(a.s)}>{a.label}</Button>)}
            <select className="input !h-9 !w-auto" value="" onChange={(e) => e.target.value === "cancelada" ? setCancelOpen(true) : e.target.value && setStatus(e.target.value as OrderStatus)} aria-label="Mover para status">
              <option value="">Mover para…</option>
              {STATUSES.filter((s) => s !== o.status).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </div>
        )}
      </div>

      {/* Pipeline */}
      <div className="card mb-4 overflow-x-auto p-4 scroll-thin">
        <div className="flex min-w-[720px] items-center">
          {PIPE.map((p, i) => {
            const st = stepState(p.key);
            return (
              <div key={p.key} className="flex flex-1 items-center">
                <div className="flex flex-col items-center gap-1.5">
                  <div className={cn("flex h-8 w-8 items-center justify-center rounded-full border-2 transition",
                    st === "done" && "border-carbon bg-carbon text-lime", st === "run" && "border-carbon bg-lime text-carbon",
                    st === "fail" && "border-red-600 bg-red-50 text-red-600", st === "wait" && "border-line bg-white text-graphite")}>
                    {st === "done" ? <Check size={15} /> : st === "run" ? <Loader2 size={14} className={p.key === "aprovacao" ? "" : "animate-spin"} /> : st === "fail" ? <X size={14} /> : <CircleDashed size={14} />}
                  </div>
                  <span className={cn("whitespace-nowrap text-[11px]", st === "wait" ? "text-graphite" : "font-medium")}>{p.label}</span>
                </div>
                {i < PIPE.length - 1 && <div className={cn("mx-2 mb-5 h-0.5 flex-1 rounded", stepState(PIPE[i + 1].key) !== "wait" ? "bg-carbon" : "bg-line")} />}
              </div>
            );
          })}
        </div>
        {tracking && <p className="mt-3 text-center text-[11px] text-graphite">Atualizando ao vivo · cada etapa é um workflow registrado em Automações</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Revisão humana */}
          {(o.status === "aguardando_aprovacao" || (o.requires_review && !final && ["recebida", "em_analise"].includes(o.status))) && (
            <section className="card border-amber-200 p-5 ring-4 ring-amber-50">
              <div className="flex items-center gap-2"><ShieldCheck size={16} className="text-amber-700" /><h2 className="text-sm font-semibold">Revisão humana obrigatória</h2></div>
              <p className="mt-1 text-xs text-graphite">A classificação automática é uma sugestão. Confirme ou altere o responsável e a data antes de agendar.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div>
                  <label className="label">Responsável {o.suggested && <span className="text-graphite">(sugerido: {o.suggested.name})</span>}</label>
                  <select className="input" value={pro} onChange={(e) => setPro(e.target.value)}>
                    <option value="">Selecione…</option>
                    {data.team.filter((p) => p.status === "ativo").map((p) => (
                      <option key={p.id} value={p.id}>{p.name} · {p.specialties.map((s) => data.categories.find((c) => c.slug === s)?.name ?? s).join(", ")}{p.availability === "ausente" ? " (ausente)" : ""}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Agendar para</label>
                  <input type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} />
                </div>
                <Button variant="primary" disabled={!pro || o.status !== "aguardando_aprovacao"} loading={busy} onClick={approve}><Check size={15} /> Aprovar e agendar</Button>
              </div>
              {o.status !== "aguardando_aprovacao" && <p className="mt-2 flex items-center gap-1.5 text-xs text-graphite"><Loader2 size={12} className="animate-spin" /> Aguardando a triagem automática terminar…</p>}
            </section>
          )}

          {/* Análise inteligente */}
          <section className="card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Bot size={16} /><h2 className="text-sm font-semibold">Análise inteligente</h2>
              {cls && <ModeBadge mode={cls.engine} />}
              {cls?.model && <span className="text-[11px] text-graphite">{cls.model}</span>}
              {cls && <span className="ml-auto text-xs text-graphite">confiança {Math.round(cls.confidence * 100)}%</span>}
            </div>
            {!cls ? (
              <div className="flex items-center gap-2 text-sm text-graphite"><Loader2 size={14} className="animate-spin" /> Aguardando classificação…</div>
            ) : (
              <>
                {cls.fallback_reason && <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">{cls.fallback_reason}</p>}
                <p className="text-sm leading-relaxed">{cls.summary}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
                  <div><dt className="text-graphite">Categoria</dt><dd className="mt-0.5 font-medium">{cat?.name ?? cls.category}</dd></div>
                  <div><dt className="text-graphite">Urgência identificada</dt><dd className="mt-0.5 font-medium">{PRIORITY_LABEL[cls.urgency]}{o.request && o.request.urgency !== cls.urgency && <span className="ml-1 text-graphite">(cliente: {PRIORITY_LABEL[o.request.urgency]})</span>}</dd></div>
                  <div><dt className="text-graphite">Tipo de atendimento</dt><dd className="mt-0.5 font-medium">{cls.attendance_type}</dd></div>
                  <div><dt className="text-graphite">Responsável recomendado</dt><dd className="mt-0.5 font-medium">{o.suggested?.name ?? "—"}</dd></div>
                </dl>
                <p className="mt-3 text-xs text-graphite">{cls.suggestion_reason}</p>
                {cls.missing_info.length > 0 && (
                  <div className="mt-4 rounded-lg bg-soft p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium"><AlertTriangle size={13} className="text-orange-600" /> Informações ausentes</div>
                    <ul className="flex flex-wrap gap-1.5">{cls.missing_info.map((m) => <li key={m} className="rounded-md border border-line bg-white px-2 py-0.5 text-xs">{m}</li>)}</ul>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Descrição */}
          <section className="card p-5">
            <h2 className="mb-2 text-sm font-semibold">Descrição do cliente</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink/90">{o.description}</p>
            {!!o.request?.attachments.length && (
              <div className="mt-4 flex flex-wrap gap-2">
                {o.request.attachments.map((a) => (
                  <a key={a.id} href={`/api/attachments/${o.id}/${a.id}`} target="_blank" className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs hover:border-graphite/50"><FileText size={13} />{a.name}</a>
                ))}
              </div>
            )}
          </section>

          {/* Histórico */}
          <section className="card p-5">
            <h2 className="mb-4 text-sm font-semibold">Histórico de atualizações</h2>
            <ol className="relative space-y-4 border-l border-line pl-5">
              {data.history.map((h) => (
                <li key={h.id} className="relative">
                  <span className={cn("absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white", h.type === "erro" ? "bg-red-500" : h.type === "status" ? "bg-carbon" : h.type === "notificacao" ? "bg-lime-dim" : "bg-graphite/50")} />
                  <p className="text-sm">{h.description}</p>
                  <p className="mt-0.5 text-[11px] text-graphite">{fmtDate(h.created_at)} · {h.actor} · {h.type}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-4">
          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Cliente</h2>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2"><Building2 size={14} className="text-graphite" />{o.client?.company_name || "—"}</div>
              <div className="font-medium">{o.client?.name}</div>
              <div className="flex items-center gap-2 text-xs"><Phone size={13} className="text-graphite" />{o.client?.phone}</div>
              <div className="flex items-center gap-2 text-xs"><Mail size={13} className="text-graphite" />{o.client?.email}</div>
              <div className="flex items-start gap-2 text-xs"><MapPin size={13} className="mt-0.5 shrink-0 text-graphite" />{o.request?.address}</div>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Execução</h2>
            <dl className="space-y-2 text-xs">
              <Row k="Responsável" v={o.assigned?.name ?? "—"} />
              <Row k="Agendada para" v={fmtDate(o.scheduled_for)} />
              <Row k="Iniciada" v={fmtDate(o.started_at)} />
              <Row k="Concluída" v={fmtDate(o.completed_at)} />
              <Row k="Duração total" v={fmtDuration(o.duration_minutes)} />
              <Row k="Tempo de execução" v={fmtDuration(o.execution_minutes)} />
            </dl>
            {!final && o.assigned_professional_id && (
              <div className="mt-4">
                <label className="label">Reatribuir</label>
                <select className="input" value={o.assigned_professional_id} onChange={(e) => act({ action: "assign", professional_id: e.target.value, version: o.version }, "Responsável alterado e notificado.")}>
                  {data.team.filter((p) => p.status === "ativo").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Notificações</h2>
            <ul className="space-y-3">
              {data.notifications.map((n) => (
                <li key={n.id} className="text-xs">
                  <div className="flex items-center gap-1.5"><ModeBadge mode={n.mode} /><span className="font-medium">{n.recipient_name}</span><span className="text-graphite">· {n.recipient_type}</span><span className="ml-auto text-graphite">{timeAgo(n.created_at)}</span></div>
                  <p className={cn("mt-1 rounded-md p-2 leading-relaxed", n.status === "falhou" ? "bg-red-50 text-red-800" : "bg-soft")}>{n.status === "falhou" ? `Falhou: ${n.error}` : n.message}</p>
                </li>
              ))}
              {!data.notifications.length && <li className="text-xs text-graphite">Nenhuma ainda.</li>}
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Workflows executados</h2>
            <ul className="space-y-2.5">
              {data.executions.map((e) => (
                <li key={e.id} className="text-xs">
                  <div className="flex items-center gap-1.5"><ModeBadge mode={e.mode} /><span className="font-medium">{e.workflow_key}</span><span className="ml-auto"><ExecStatus status={e.status} /></span></div>
                  <p className="mt-0.5 text-graphite">{e.error && e.status === "falhou" ? e.error : e.action_summary} <span className="whitespace-nowrap"><Clock size={10} className="inline" /> {e.duration_ms != null ? `${e.duration_ms} ms` : "…"} · {e.attempts} tent.</span></p>
                </li>
              ))}
              {!data.executions.length && <li className="text-xs text-graphite">Dados históricos de demonstração (sem execuções).</li>}
            </ul>
          </section>
        </div>
      </div>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancelar ordem">
        <label className="label">Motivo (será informado ao cliente)</label>
        <textarea className="input min-h-[90px]" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setCancelOpen(false)}>Voltar</Button>
          <Button variant="danger" disabled={reason.trim().length < 3} onClick={() => { setStatus("cancelada", reason); setCancelOpen(false); }}>Cancelar ordem</Button>
        </div>
      </Modal>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-graphite">{k}</dt><dd className="text-right font-medium">{v}</dd></div>;
}
