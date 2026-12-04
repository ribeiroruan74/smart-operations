"use client";
import Link from "next/link";
import { PageHeader, PriorityBadge, Skeleton, StatusBadge, apiSend, cn, fmtDuration, useApi, useToast } from "@/components/ui";
import { AVAILABILITY, AVAILABILITY_LABEL } from "@/config/domain";
import type { Category, OrderWithRelations, ProfessionalWithStats } from "@/lib/types";

type Data = { team: ProfessionalWithStats[]; categories: Category[]; orders: OrderWithRelations[] };
const AV_STYLE = { disponivel: "bg-emerald-500", em_campo: "bg-sky-500", ausente: "bg-zinc-300" } as const;

export default function TeamPage() {
  const { data, reload } = useApi<Data>("/api/team", { poll: 10000 });
  const toast = useToast();
  const cat = (s: string) => data?.categories.find((c) => c.slug === s)?.name ?? s;

  const patchPro = async (id: string, body: Record<string, unknown>) => {
    try { await apiSend(`/api/team/${id}`, "PATCH", body); toast("ok", "Profissional atualizado."); reload(); }
    catch (e) { toast("err", (e as Error).message); }
  };
  const assign = async (o: OrderWithRelations, proId: string) => {
    try {
      await apiSend(`/api/orders/${o.id}`, "PATCH", o.status === "aguardando_aprovacao" ? { action: "approve", professional_id: proId } : { action: "assign", professional_id: proId, version: o.version });
      toast("ok", `${o.protocol} distribuída.`); reload();
    } catch (e) { toast("err", (e as Error).message); }
  };

  const unassigned = (data?.orders ?? []).filter((o) => !o.assigned_professional_id);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Equipe" subtitle="Especialidades, disponibilidade, carga de trabalho e desempenho." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {!data && Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-52" />)}
        {data?.team.map((p) => {
          const pct = Math.min(100, (p.open_orders / p.max_concurrent) * 100);
          const mine = data.orders.filter((o) => o.assigned_professional_id === p.id);
          return (
            <div key={p.id} className={cn("card flex flex-col p-4", p.status === "inativo" && "opacity-60")}>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-carbon font-display text-sm font-semibold text-lime">
                  {p.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{p.name}</div>
                  <div className="text-xs text-graphite">{p.role}</div>
                </div>
                <span className={cn("mt-1.5 h-2 w-2 rounded-full", AV_STYLE[p.availability])} title={AVAILABILITY_LABEL[p.availability]} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {p.specialties.map((s) => <span key={s} className="rounded-md bg-soft px-1.5 py-0.5 text-[11px]">{cat(s)}</span>)}
              </div>
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs"><span className="text-graphite">Carga atual</span><span className="tabular-nums">{p.open_orders}/{p.max_concurrent}</span></div>
                <div className="h-1.5 rounded-full bg-black/[.05]"><div className={cn("h-full rounded-full transition-all", pct >= 100 ? "bg-red-500" : pct >= 75 ? "bg-orange-400" : "bg-carbon")} style={{ width: `${pct}%` }} /></div>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-soft py-1.5"><dt className="text-[10px] text-graphite">Concluídas</dt><dd className="font-semibold tabular-nums">{p.completed_orders}</dd></div>
                <div className="rounded-lg bg-soft py-1.5"><dt className="text-[10px] text-graphite">Exec. média</dt><dd className="font-semibold">{fmtDuration(p.avg_execution_minutes)}</dd></div>
                <div className="rounded-lg bg-soft py-1.5"><dt className="text-[10px] text-graphite">No prazo</dt><dd className="font-semibold">{p.on_time_rate == null ? "—" : `${p.on_time_rate}%`}</dd></div>
              </dl>
              {mine.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {mine.slice(0, 3).map((o) => (
                    <li key={o.id}><Link href={`/painel/ordens/${o.id}`} className="flex items-center justify-between gap-2 text-[11px] hover:underline"><span className="truncate">{o.protocol}</span><StatusBadge status={o.status} /></Link></li>
                  ))}
                </ul>
              )}
              <div className="mt-auto flex gap-2 pt-4">
                <select className="input !h-8 !py-0 !text-xs" value={p.availability} onChange={(e) => patchPro(p.id, { availability: e.target.value })} aria-label="Disponibilidade">
                  {AVAILABILITY.map((a) => <option key={a} value={a}>{AVAILABILITY_LABEL[a]}</option>)}
                </select>
                <select className="input !h-8 !w-28 !py-0 !text-xs" value={p.status} onChange={(e) => patchPro(p.id, { status: e.target.value })} aria-label="Status">
                  <option value="ativo">Ativo</option><option value="inativo">Inativo</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>

      <section className="card mt-6 p-5">
        <h2 className="text-sm font-semibold">Distribuição de tarefas</h2>
        <p className="mb-4 text-xs text-graphite">Ordens abertas sem responsável. A sugestão automática considera especialidade, disponibilidade e carga.</p>
        <div className="divide-y divide-line">
          {unassigned.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <Link href={`/painel/ordens/${o.id}`} className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{o.title}</div>
                <div className="text-xs text-graphite">{o.protocol} · {o.category ? cat(o.category) : "em classificação"}</div>
              </Link>
              <PriorityBadge priority={o.priority} />
              <StatusBadge status={o.status} />
              <select className="input !h-8 !w-56 !py-0 !text-xs" defaultValue="" onChange={(e) => e.target.value && assign(o, e.target.value)}>
                <option value="">{o.suggested ? `Aprovar sugestão: ${o.suggested.name}` : "Atribuir a…"}</option>
                {o.suggested && <option value={o.suggested.id}>✓ {o.suggested.name} (sugerido)</option>}
                {data?.team.filter((p) => p.status === "ativo").map((p) => <option key={p.id} value={p.id}>{p.name} · {p.open_orders}/{p.max_concurrent}</option>)}
              </select>
            </div>
          ))}
          {data && !unassigned.length && <p className="py-6 text-center text-sm text-graphite">Todas as ordens abertas têm responsável.</p>}
        </div>
      </section>
    </div>
  );
}
