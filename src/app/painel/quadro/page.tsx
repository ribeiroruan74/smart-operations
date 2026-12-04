"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { GripVertical, User } from "lucide-react";
import { PageHeader, PriorityBadge, Skeleton, apiSend, cn, fmtDate, useApi, useToast, Modal, Button } from "@/components/ui";
import { STATUSES, STATUS_LABEL, type OrderStatus } from "@/config/domain";
import type { Category, OrderWithRelations, Professional } from "@/lib/types";

type Data = { orders: OrderWithRelations[]; team: Professional[]; categories: Category[] };
const ACCENT: Record<OrderStatus, string> = {
  recebida: "bg-zinc-300", em_analise: "bg-sky-400", aguardando_aprovacao: "bg-amber-400", agendada: "bg-indigo-400",
  em_execucao: "bg-carbon", aguardando_material: "bg-orange-400", concluida: "bg-lime-dim", cancelada: "bg-zinc-200",
};

export default function Board() {
  const { data, setData, reload } = useApi<Data>("/api/orders", { poll: 8000 });
  const toast = useToast();
  const router = useRouter();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<OrderStatus | null>(null);
  const [hideOld, setHideOld] = useState(true);
  const [cancel, setCancel] = useState<OrderWithRelations | null>(null);
  const [reason, setReason] = useState("");

  const move = async (o: OrderWithRelations, to: OrderStatus, note?: string) => {
    if (o.status === to) return;
    if (to === "cancelada" && !note) { setCancel(o); setReason(""); return; }
    if (o.status === "aguardando_aprovacao" && !o.assigned_professional_id && to !== "cancelada") {
      toast("info", "Esta ordem precisa de revisão humana: aprove o responsável primeiro.");
      router.push(`/painel/ordens/${o.id}`);
      return;
    }
    const prev = data;
    setData((d) => d && { ...d, orders: d.orders.map((x) => (x.id === o.id ? { ...x, status: to } : x)) }); // otimista
    try {
      await apiSend(`/api/orders/${o.id}`, "PATCH", { action: "status", status: to, version: o.version, note });
      toast("ok", `${o.protocol} → ${STATUS_LABEL[to]}. Workflow de status disparado.`);
      reload();
    } catch (e) {
      setData(prev);
      toast("err", (e as Error).message);
    }
  };

  const cutoff = Date.now() - 7 * 86400_000;
  const visible = (o: OrderWithRelations) => !hideOld || !["concluida", "cancelada"].includes(o.status) || new Date(o.updated_at).getTime() > cutoff;

  return (
    <div className="animate-fade-in">
      <PageHeader title="Quadro operacional" subtitle="Arraste os cartões entre colunas. Cada movimento atualiza o banco e dispara a automação."
        actions={<label className="flex items-center gap-2 text-xs text-graphite"><input type="checkbox" checked={hideOld} onChange={(e) => setHideOld(e.target.checked)} className="accent-carbon" /> Ocultar encerradas há +7 dias</label>} />
      <div className="-mx-4 overflow-x-auto px-4 pb-4 scroll-thin md:-mx-8 md:px-8">
        <div className="flex gap-3">
          {STATUSES.map((s) => {
            const items = (data?.orders ?? []).filter((o) => o.status === s && visible(o));
            return (
              <div key={s}
                onDragOver={(e) => { e.preventDefault(); setOver(s); }}
                onDragLeave={() => setOver((x) => (x === s ? null : x))}
                onDrop={(e) => { e.preventDefault(); setOver(null); const o = data?.orders.find((x) => x.id === drag); if (o) move(o, s); setDrag(null); }}
                className={cn("flex w-[272px] shrink-0 flex-col rounded-xl border bg-black/[.025] transition", over === s ? "border-carbon bg-lime/10" : "border-transparent")}>
                <div className="flex items-center gap-2 px-3 pb-2 pt-3">
                  <span className={cn("h-2 w-2 rounded-full", ACCENT[s])} />
                  <span className="text-xs font-semibold">{STATUS_LABEL[s]}</span>
                  <span className="ml-auto rounded bg-white px-1.5 text-[11px] tabular-nums text-graphite">{items.length}</span>
                </div>
                <div className="flex min-h-[120px] flex-col gap-2 p-2">
                  {!data && <Skeleton className="h-24" />}
                  {items.map((o) => (
                    <div key={o.id} draggable={!["concluida", "cancelada"].includes(o.status)}
                      onDragStart={() => setDrag(o.id)} onDragEnd={() => { setDrag(null); setOver(null); }}
                      className={cn("card group cursor-grab p-3 shadow-[0_1px_0_rgba(0,0,0,.03)] transition hover:border-graphite/40 active:cursor-grabbing", drag === o.id && "opacity-40")}>
                      <div className="flex items-start gap-1">
                        <Link href={`/painel/ordens/${o.id}`} className="min-w-0 flex-1">
                          <div className="font-mono text-[10px] text-graphite">{o.protocol}</div>
                          <div className="mt-0.5 line-clamp-2 text-[13px] font-medium leading-snug">{o.title}</div>
                        </Link>
                        <GripVertical size={14} className="mt-1 shrink-0 text-graphite/40 group-hover:text-graphite" />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <PriorityBadge priority={o.priority} />
                        <span className="flex items-center gap-1 text-[11px] text-graphite"><User size={11} />{o.assigned?.name.split(" ")[0] ?? (o.suggested ? `sug. ${o.suggested.name.split(" ")[0]}` : "—")}</span>
                      </div>
                      {o.due_at && !["concluida", "cancelada"].includes(o.status) && (
                        <div className={cn("mt-2 text-[10px]", new Date(o.due_at) < new Date() ? "text-red-600" : "text-graphite")}>Prazo {fmtDate(o.due_at)}</div>
                      )}
                      {/* Alternativa acessível ao arrastar */}
                      <select aria-label="Mover para" className="mt-2 w-full rounded border border-line bg-white px-1 py-0.5 text-[11px] text-graphite opacity-0 transition focus:opacity-100 group-hover:opacity-100 disabled:hidden"
                        value="" disabled={["concluida", "cancelada"].includes(o.status)} onChange={(e) => e.target.value && move(o, e.target.value as OrderStatus)}>
                        <option value="">Mover para…</option>
                        {STATUSES.filter((x) => x !== o.status).map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Modal open={!!cancel} onClose={() => setCancel(null)} title={`Cancelar ${cancel?.protocol ?? ""}`}>
        <label className="label">Motivo</label>
        <textarea className="input min-h-[80px]" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setCancel(null)}>Voltar</Button>
          <Button variant="danger" disabled={reason.trim().length < 3} onClick={() => { move(cancel!, "cancelada", reason); setCancel(null); }}>Cancelar ordem</Button>
        </div>
      </Modal>
    </div>
  );
}
