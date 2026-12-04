"use client";
import Link from "next/link";
import { ArrowUpRight, Clock, Flame, Inbox, PlayCircle, CheckCircle2, Hourglass, AlertOctagon } from "lucide-react";
import { DailyChart, HBars, Ring, StackBar } from "@/components/charts";
import { PageHeader, PriorityBadge, Skeleton, StatusBadge, fmtDuration, timeAgo, useApi, ModeBadge, ExecStatus } from "@/components/ui";
import { STATUS_LABEL, type OrderStatus } from "@/config/domain";
import type { OrderWithRelations, WorkflowExecution } from "@/lib/types";

type Metrics = {
  totals: Record<string, number | null>;
  por_status: { status: OrderStatus; total: number }[];
  por_categoria: { slug: string; name: string; total: number }[];
  serie_diaria: { label: string; abertas: number; concluidas: number }[];
};
const COLORS: Record<OrderStatus, string> = {
  recebida: "#d4d4cc", em_analise: "#7dd3fc", aguardando_aprovacao: "#fbbf24", agendada: "#818cf8",
  em_execucao: "#101110", aguardando_material: "#fb923c", concluida: "#b5d94e", cancelada: "#e4e4dc",
};

export default function Overview() {
  const { data: m } = useApi<Metrics>("/api/metrics", { poll: 6000 });
  const { data: o } = useApi<{ orders: OrderWithRelations[] }>("/api/orders", { poll: 6000 });
  const { data: a } = useApi<{ executions: WorkflowExecution[] }>("/api/automations", { poll: 6000 });
  const t = m?.totals;

  const kpis = [
    { label: "Ordens recebidas", hint: "últimos 30 dias", value: t?.recebidas_30d, icon: Inbox },
    { label: "Em execução", hint: "agora em campo", value: t?.em_execucao, icon: PlayCircle, accent: true },
    { label: "Pendentes", hint: `${t?.aguardando_aprovacao ?? 0} aguardando aprovação`, value: t?.pendentes, icon: Hourglass },
    { label: "Concluídas", hint: `${t?.canceladas ?? 0} canceladas`, value: t?.concluidas, icon: CheckCircle2 },
    { label: "Urgentes abertas", hint: `${t?.atrasadas ?? 0} fora do prazo`, value: t?.urgentes, icon: Flame, warn: (t?.urgentes ?? 0) > 0 },
    { label: "Tempo médio de conclusão", hint: `execução média ${fmtDuration(t?.tempo_medio_execucao_min)}`, value: t ? fmtDuration(t.tempo_medio_conclusao_min) : undefined, icon: Clock },
  ];
  const urgent = (o?.orders ?? []).filter((x) => (x.priority === "critica" || x.priority === "alta") && !["concluida", "cancelada"].includes(x.status)).slice(0, 5);
  const pending = (o?.orders ?? []).filter((x) => x.status === "aguardando_aprovacao").slice(0, 5);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Visão geral" subtitle="Indicadores operacionais em tempo real da NEXO Serviços." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className={`card p-4 ${k.accent ? "!bg-carbon !border-carbon text-soft" : ""}`}>
            <div className="flex items-center justify-between">
              <span className={`text-xs ${k.accent ? "text-soft/60" : "text-graphite"}`}>{k.label}</span>
              <k.icon size={15} className={k.accent ? "text-lime" : k.warn ? "text-orange-600" : "text-graphite"} />
            </div>
            {!t ?<Skeleton className="mt-3 h-8 w-16" /> : <div className="mt-2 font-display text-[28px] font-semibold leading-none tabular-nums">{k.value ?? "—"}</div>}
            <div className={`mt-1.5 text-[11px] ${k.accent ? "text-soft/45" : "text-graphite"}`}>{k.hint}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Desempenho · últimos 14 dias</h2>
          </div>
          {m ? <DailyChart data={m.serie_diaria} /> : <Skeleton className="h-52" />}
        </section>
        <section className="card p-5">
          <h2 className="mb-4 text-sm font-semibold">Cumprimento do prazo (SLA)</h2>
          {m ? <Ring value={t?.sla_cumprido_pct as number | null} label="das ordens concluídas dentro do prazo" /> : <Skeleton className="h-20" />}
          <h3 className="mb-3 mt-6 text-xs font-medium text-graphite">Distribuição por status</h3>
          {m && <StackBar parts={m.por_status.map((s) => ({ label: STATUS_LABEL[s.status], value: s.total, color: COLORS[s.status] }))} />}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="mb-4 text-sm font-semibold">Ordens por categoria</h2>
          {m ? <HBars data={m.por_categoria.map((c) => ({ label: c.name, value: c.total }))} /> : <Skeleton className="h-40" />}
        </section>
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Aguardando aprovação</h2>
            <span className="rounded-md bg-amber-50 px-1.5 text-xs text-amber-800">{pending.length}</span>
          </div>
          <ul className="divide-y divide-line">
            {pending.map((x) => (
              <li key={x.id}>
                <Link href={`/painel/ordens/${x.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{x.title}</div>
                    <div className="text-xs text-graphite">{x.protocol} · sugerido: {x.suggested?.name ?? "—"}</div>
                  </div>
                  <PriorityBadge priority={x.priority} />
                </Link>
              </li>
            ))}
            {!pending.length && <li className="py-6 text-center text-sm text-graphite">Nenhuma triagem pendente.</li>}
          </ul>
          <h2 className="mb-2 mt-5 flex items-center gap-1.5 text-sm font-semibold"><AlertOctagon size={14} className="text-orange-600" /> Urgentes</h2>
          <ul className="divide-y divide-line">
            {urgent.map((x) => (
              <li key={x.id}>
                <Link href={`/painel/ordens/${x.id}`} className="flex items-center gap-3 py-2 hover:opacity-80">
                  <span className="min-w-0 flex-1 truncate text-sm">{x.title}</span>
                  <StatusBadge status={x.status} />
                </Link>
              </li>
            ))}
            {!urgent.length && <li className="py-4 text-center text-sm text-graphite">Nada urgente em aberto.</li>}
          </ul>
        </section>
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Automações recentes</h2>
            <Link href="/painel/automacoes" className="flex items-center gap-0.5 text-xs text-graphite hover:text-ink">Ver todas <ArrowUpRight size={12} /></Link>
          </div>
          <ul className="space-y-2.5">
            {(a?.executions ?? []).slice(0, 8).map((e) => (
              <li key={e.id} className="flex items-start gap-2 text-xs">
                <ModeBadge mode={e.mode} />
                <div className="min-w-0 flex-1">
                  <div className="truncate">{e.action_summary ?? e.error ?? e.workflow_key}</div>
                  <div className="text-graphite">{e.protocol ?? "—"} · {timeAgo(e.started_at)}</div>
                </div>
                <ExecStatus status={e.status} />
              </li>
            ))}
            {a && !a.executions.length && <li className="py-6 text-center text-sm text-graphite">Crie uma solicitação de teste para ver os workflows rodando.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
