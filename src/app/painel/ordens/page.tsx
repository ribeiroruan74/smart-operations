"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Search, Sparkles } from "lucide-react";
import { PageHeader, PriorityBadge, Skeleton, StatusBadge, apiSend, fmtDate, useApi, useToast, Empty, cn, Modal, Button } from "@/components/ui";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, type OrderStatus } from "@/config/domain";
import type { Category, OrderWithRelations, Professional } from "@/lib/types";

type Data = { orders: OrderWithRelations[]; team: Professional[]; categories: Category[] };
type SortKey = "protocol" | "client" | "category" | "assigned" | "priority" | "status" | "created_at";

export default function OrdersPage() {
  const { data, loading, reload } = useApi<Data>("/api/orders", { poll: 10000 });
  const toast = useToast();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fPrio, setFPrio] = useState("");
  const [fCat, setFCat] = useState("");
  const [fPro, setFPro] = useState("");
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "created_at", dir: -1 });
  const [cancelFor, setCancelFor] = useState<OrderWithRelations | null>(null);
  const [reason, setReason] = useState("");

  const catName = (s: string | null) => data?.categories.find((c) => c.slug === s)?.name ?? "—";

  const rows = useMemo(() => {
    if (!data) return [];
    const term = q.trim().toLowerCase();
    const val = (o: OrderWithRelations, k: SortKey): string | number => {
      switch (k) {
        case "client": return o.client?.company_name || o.client?.name || "";
        case "category": return catName(o.category);
        case "assigned": return o.assigned?.name ?? "";
        case "priority": return PRIORITIES.indexOf(o.priority);
        case "status": return STATUSES.indexOf(o.status);
        default: return (o as unknown as Record<string, string>)[k] ?? "";
      }
    };
    return data.orders
      .filter((o) => !fStatus || o.status === fStatus)
      .filter((o) => !fPrio || o.priority === fPrio)
      .filter((o) => !fCat || o.category === fCat)
      .filter((o) => !fPro || (fPro === "none" ? !o.assigned_professional_id : o.assigned_professional_id === fPro))
      .filter((o) => !term || [o.protocol, o.title, o.client?.name, o.client?.company_name, o.description].some((s) => s?.toLowerCase().includes(term)))
      .sort((a, b) => {
        const x = val(a, sort.k), y = val(b, sort.k);
        return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, q, fStatus, fPrio, fCat, fPro, sort]);

  const update = async (o: OrderWithRelations, body: Record<string, unknown>) => {
    try {
      const r = await apiSend<{ triggered: string[] }>(`/api/orders/${o.id}`, "PATCH", { ...body, version: o.version });
      toast("ok", `${o.protocol} atualizada${r.triggered.length ? " · automação disparada" : ""}.`);
      reload();
    } catch (e) {
      toast("err", (e as Error).message);
      reload();
    }
  };
  const onStatus = (o: OrderWithRelations, s: OrderStatus) => {
    if (s === "cancelada") {
      setCancelFor(o);
      setReason("");
      return;
    }
    if (o.status === "aguardando_aprovacao" && !o.assigned_professional_id) {
      toast("info", "Revise a triagem e aprove a atribuição primeiro.");
      router.push(`/painel/ordens/${o.id}`);
      return;
    }
    update(o, { action: "status", status: s });
  };

  const Th = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => (
    <th className={cn("px-3 py-2.5 text-left text-xs font-medium text-graphite", className)}>
      <button onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : 1 }))} className="inline-flex items-center gap-1 hover:text-ink">
        {children}
        {sort.k === k && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
      </button>
    </th>
  );

  return (
    <div className="animate-fade-in">
      <PageHeader title="Ordens de serviço" subtitle={data ? `${rows.length} de ${data.orders.length} ordens` : "Carregando…"} />

      <div className="card mb-3 flex flex-wrap items-center gap-2 p-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-graphite" />
          <input className="input !pl-9" placeholder="Buscar protocolo, cliente, descrição…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
          <option value="">Todos os status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select className="input !w-auto" value={fPrio} onChange={(e) => setFPrio(e.target.value)}>
          <option value="">Toda prioridade</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
        </select>
        <select className="input !w-auto" value={fCat} onChange={(e) => setFCat(e.target.value)}>
          <option value="">Todas categorias</option>
          {data?.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        <select className="input !w-auto" value={fPro} onChange={(e) => setFPro(e.target.value)}>
          <option value="">Todos responsáveis</option>
          <option value="none">Sem responsável</option>
          {data?.team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {(q || fStatus || fPrio || fCat || fPro) && <button className="px-2 text-xs text-graphite hover:text-ink" onClick={() => { setQ(""); setFStatus(""); setFPrio(""); setFCat(""); setFPro(""); }}>Limpar</button>}
      </div>

      <div className="card overflow-x-auto scroll-thin">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="border-b border-line bg-soft/60">
            <tr>
              <Th k="protocol">Protocolo</Th>
              <Th k="client">Cliente</Th>
              <Th k="category">Categoria</Th>
              <Th k="assigned">Responsável</Th>
              <Th k="priority">Prioridade</Th>
              <Th k="status">Status</Th>
              <Th k="created_at">Data</Th>
            </tr>
          </thead>
          <tbody>
            {loading && !data && Array.from({ length: 6 }).map((_, i) => (
              <tr key={i}><td colSpan={7} className="px-3 py-2"><Skeleton className="h-7" /></td></tr>
            ))}
            {rows.map((o) => (
              <tr key={o.id} className="group border-b border-line/70 last:border-0 hover:bg-soft/60">
                <td className="px-3 py-2.5">
                  <Link href={`/painel/ordens/${o.id}`} className="font-mono text-xs font-medium hover:underline">{o.protocol}</Link>
                  {o.requires_review && o.status === "aguardando_aprovacao" && <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-amber-50 px-1 text-[10px] text-amber-800"><Sparkles size={9} /> revisar</span>}
                </td>
                <td className="px-3 py-2.5">
                  <Link href={`/painel/ordens/${o.id}`} className="block max-w-[220px]">
                    <div className="truncate font-medium">{o.client?.company_name || o.client?.name}</div>
                    <div className="truncate text-xs text-graphite">{o.client?.name}</div>
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-graphite">{catName(o.category)}</td>
                <td className="px-3 py-2.5">
                  <select
                    className="w-40 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm hover:border-line focus:border-carbon disabled:opacity-60"
                    value={o.assigned_professional_id ?? ""}
                    disabled={["concluida", "cancelada"].includes(o.status)}
                    onChange={(e) => e.target.value && update(o, o.status === "aguardando_aprovacao" ? { action: "approve", professional_id: e.target.value } : { action: "assign", professional_id: e.target.value })}
                  >
                    <option value="">{o.suggested ? `Sugerido: ${o.suggested.name.split(" ")[0]}` : "— atribuir —"}</option>
                    {data?.team.filter((p) => p.status === "ativo").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2.5"><PriorityBadge priority={o.priority} /></td>
                <td className="px-3 py-2.5">
                  <div className="relative inline-block">
                    <StatusBadge status={o.status} />
                    <select aria-label="Alterar status" className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default" value={o.status} disabled={["concluida", "cancelada"].includes(o.status)} onChange={(e) => onStatus(o, e.target.value as OrderStatus)}>
                      {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                    </select>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-graphite">{fmtDate(o.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && !rows.length && <div className="p-6"><Empty title="Nenhuma ordem encontrada">Ajuste a busca ou os filtros.</Empty></div>}
      </div>

      <Modal open={!!cancelFor} onClose={() => setCancelFor(null)} title={`Cancelar ${cancelFor?.protocol ?? ""}`}>
        <label className="label">Motivo do cancelamento (será informado ao cliente)</label>
        <textarea className="input min-h-[90px]" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setCancelFor(null)}>Voltar</Button>
          <Button variant="danger" disabled={reason.trim().length < 3} onClick={() => { update(cancelFor!, { action: "status", status: "cancelada", note: reason }); setCancelFor(null); }}>Cancelar ordem</Button>
        </div>
      </Modal>
    </div>
  );
}
