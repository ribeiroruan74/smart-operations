"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { X, CheckCircle2, AlertTriangle, Info } from "lucide-react";
import { PRIORITY_LABEL, STATUS_LABEL, type OrderStatus, type Priority } from "@/config/domain";

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- Button ---------- */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "dark" | "ghost" | "outline" | "danger";
  size?: "sm" | "md";
  loading?: boolean;
};
export function Button({ variant = "outline", size = "md", loading, className, children, disabled, ...p }: BtnProps) {
  return (
    <button
      {...p}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
        size === "sm" ? "h-8 px-3 text-xs" : "h-9 px-4 text-sm",
        variant === "primary" && "bg-lime text-carbon hover:bg-lime-dim shadow-[inset_0_-1px_0_rgba(0,0,0,.08)]",
        variant === "dark" && "bg-carbon text-soft hover:bg-carbon-3",
        variant === "ghost" && "text-graphite hover:text-ink hover:bg-black/5",
        variant === "outline" && "border border-line bg-white text-ink hover:border-graphite/50",
        variant === "danger" && "border border-red-200 bg-white text-red-700 hover:bg-red-50",
        className,
      )}
    >
      {loading && <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />}
      {children}
    </button>
  );
}

/* ---------- Badges ---------- */
const STATUS_STYLE: Record<OrderStatus, string> = {
  recebida: "bg-zinc-100 text-zinc-700",
  em_analise: "bg-sky-50 text-sky-700",
  aguardando_aprovacao: "bg-amber-50 text-amber-800",
  agendada: "bg-indigo-50 text-indigo-700",
  em_execucao: "bg-carbon text-lime",
  aguardando_material: "bg-orange-50 text-orange-700",
  concluida: "bg-emerald-50 text-emerald-700",
  cancelada: "bg-zinc-100 text-zinc-500 line-through",
};
export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium", STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>;
}
const PRIO_DOT: Record<Priority, string> = { baixa: "bg-zinc-300", media: "bg-sky-400", alta: "bg-orange-500", critica: "bg-red-600" };
export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
      <span className={cn("h-2 w-2 rounded-full", PRIO_DOT[priority])} />
      {PRIORITY_LABEL[priority]}
    </span>
  );
}
/** Distingue claramente execução real, local, simulada. */
export function ModeBadge({ mode }: { mode: string }) {
  const map: Record<string, [string, string]> = {
    real: ["Real", "bg-emerald-600 text-white"],
    n8n: ["n8n", "bg-[#ea4b71] text-white"],
    local: ["Motor interno", "bg-carbon text-soft"],
    simulado: ["Simulado", "bg-amber-100 text-amber-900 border border-amber-200"],
    interno: ["Painel", "bg-zinc-100 text-zinc-700"],
    openai: ["IA · OpenAI", "bg-violet-100 text-violet-800"],
    regras: ["Regras", "bg-zinc-100 text-zinc-700"],
    arquivo: ["Local · demo", "bg-amber-100 text-amber-900 border border-amber-200"],
    supabase: ["Supabase", "bg-emerald-600 text-white"],
  };
  const [label, cls] = map[mode] ?? [mode, "bg-zinc-100 text-zinc-700"];
  return <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", cls)}>{label}</span>;
}
export function ExecStatus({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    sucesso: ["Sucesso", "text-emerald-700 bg-emerald-50"],
    falhou: ["Falhou", "text-red-700 bg-red-50"],
    em_execucao: ["Em execução", "text-sky-700 bg-sky-50"],
    duplicado: ["Duplicado ignorado", "text-zinc-600 bg-zinc-100"],
  };
  const [l, c] = map[status] ?? [status, "bg-zinc-100"];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium", c)}>
      {status === "em_execucao" && <span className="h-1.5 w-1.5 rounded-full bg-sky-500 pulse-dot" />}
      {l}
    </span>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, width = "max-w-lg" }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; width?: string }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-carbon/40 p-4 pt-[10vh] backdrop-blur-[2px] animate-fade-in" onMouseDown={onClose}>
      <div className={cn("card w-full shadow-2xl animate-slide-up", width)} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h3 className="text-base font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded p-1 text-graphite hover:bg-black/5" aria-label="Fechar"><X size={16} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Toast ---------- */
type Toast = { id: number; kind: "ok" | "err" | "info"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, kind, text }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className="card flex items-start gap-2.5 px-3.5 py-3 text-sm shadow-lg animate-slide-up">
            {t.kind === "ok" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> : t.kind === "err" ? <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-600" /> : <Info size={16} className="mt-0.5 shrink-0 text-graphite" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------- Data hook ---------- */
export function useApi<T>(url: string | null, opts: { poll?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const urlRef = useRef(url);
  urlRef.current = url;
  const load = useCallback(async () => {
    if (!urlRef.current) return;
    try {
      const r = await fetch(urlRef.current, { cache: "no-store" });
      if (r.status === 401) {
        window.location.href = "/login?next=" + encodeURIComponent(window.location.pathname);
        return;
      }
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erro ao carregar");
      setData(j);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    setLoading(true);
    load();
    if (!opts.poll) return;
    const t = setInterval(() => document.visibilityState === "visible" && load(), opts.poll);
    return () => clearInterval(t);
  }, [url, opts.poll, load]);
  return { data, error, loading, reload: load, setData };
}

export async function apiSend<T = unknown>(url: string, method: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Falha na operação");
  return j as T;
}

/* ---------- Misc ---------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-black/[.06]", className)} />;
}
export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-graphite">{children}</div>}
    </div>
  );
}
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-graphite">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export const fmtDate = (iso?: string | null, withTime = true) =>
  iso ? new Date(iso).toLocaleString("pt-BR", withTime ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
export const fmtDuration = (min?: number | null) => {
  if (min == null) return "—";
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  if (h < 48) return `${h}h${m ? String(m).padStart(2, "0") : ""}`;
  return `${(min / 1440).toFixed(1)} dias`;
};
export const timeAgo = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86400)} d`;
};
