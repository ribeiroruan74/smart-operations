"use client";
import Link from "next/link";
import { useMemo, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { PageHeader, Skeleton, cn, fmtDate, useApi } from "@/components/ui";
import type { HistoryEvent } from "@/lib/types";

const TYPES: { key: string; label: string; dot: string }[] = [
  { key: "solicitacao", label: "Solicitações", dot: "bg-sky-500" },
  { key: "classificacao", label: "Classificações", dot: "bg-violet-500" },
  { key: "distribuicao", label: "Distribuições", dot: "bg-indigo-500" },
  { key: "aprovacao", label: "Aprovações", dot: "bg-amber-500" },
  { key: "status", label: "Mudanças de status", dot: "bg-carbon" },
  { key: "notificacao", label: "Notificações", dot: "bg-lime-dim" },
  { key: "conclusao", label: "Conclusões", dot: "bg-emerald-500" },
  { key: "erro", label: "Erros de automação", dot: "bg-red-500" },
  { key: "sistema", label: "Sistema", dot: "bg-zinc-400" },
];

function HistoryInner() {
  const initial = useSearchParams().get("tipo") ?? "";
  const { data } = useApi<{ history: HistoryEvent[] }>("/api/history", { poll: 8000 });
  const [type, setType] = useState(initial);
  const [q, setQ] = useState("");
  const rows = useMemo(() => (data?.history ?? []).filter((h) => (!type || h.type === type) && (!q || `${h.description} ${h.protocol} ${h.actor}`.toLowerCase().includes(q.toLowerCase()))), [data, type, q]);
  const counts = useMemo(() => Object.fromEntries(TYPES.map((t) => [t.key, (data?.history ?? []).filter((h) => h.type === t.key).length])), [data]);

  // agrupa por dia
  const groups = useMemo(() => {
    const g: Record<string, HistoryEvent[]> = {};
    rows.slice(0, 400).forEach((h) => {
      const d = new Date(h.created_at).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
      (g[d] ??= []).push(h);
    });
    return Object.entries(g);
  }, [rows]);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Histórico" subtitle="Registro auditável de tudo o que aconteceu: quem, o quê e quando." />
      <div className="mb-4 flex flex-wrap gap-1.5">
        <button onClick={() => setType("")} className={cn("rounded-full border px-3 py-1 text-xs", !type ? "border-carbon bg-carbon text-soft" : "border-line bg-white")}>Tudo</button>
        {TYPES.map((t) => (
          <button key={t.key} onClick={() => setType(t.key)} className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs", type === t.key ? "border-carbon bg-carbon text-soft" : "border-line bg-white")}>
            <i className={cn("h-1.5 w-1.5 rounded-full", t.dot)} />{t.label}<span className="tabular-nums opacity-60">{counts[t.key] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="relative mb-4 max-w-md">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-graphite" />
        <input className="input !pl-9" placeholder="Buscar por protocolo, pessoa ou texto…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!data && <Skeleton className="h-96" />}
      <div className="space-y-6">
        {groups.map(([day, items]) => (
          <section key={day}>
            <h2 className="mb-2 text-xs font-medium capitalize text-graphite">{day}</h2>
            <div className="card divide-y divide-line">
              {items.map((h) => (
                <div key={h.id} className="flex items-start gap-3 px-4 py-2.5">
                  <i className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", TYPES.find((t) => t.key === h.type)?.dot)} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm", h.type === "erro" && "text-red-700")}>{h.description}</p>
                    <p className="mt-0.5 text-[11px] text-graphite">
                      {new Date(h.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {h.actor}
                      {h.protocol && h.order_id && <> · <Link href={`/painel/ordens/${h.order_id}`} className="font-mono hover:underline">{h.protocol}</Link></>}
                      {h.metadata?.origem === "dados_demo" && " · dado de demonstração"}
                    </p>
                  </div>
                  <span className="hidden text-[11px] text-graphite sm:block">{fmtDate(h.created_at)}</span>
                </div>
              ))}
            </div>
          </section>
        ))}
        {data && !rows.length && <p className="py-10 text-center text-sm text-graphite">Nenhum registro.</p>}
      </div>
    </div>
  );
}

export default function HistoryPage() {
  return <Suspense><HistoryInner /></Suspense>;
}
