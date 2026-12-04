"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import {
  LayoutDashboard, ClipboardList, KanbanSquare, Users, Workflow, History, PlugZap, Bell, LogOut, Plus, Menu, X, FlaskConical,
} from "lucide-react";
import { Button, ModeBadge, ToastProvider, cn, timeAgo, useApi, useToast, apiSend } from "./ui";
import type { Notification } from "@/lib/types";

export interface SystemInfo {
  user: { name: string; email: string; role: string };
  company: { name: string; slug: string } | null;
  integrations: { database: string; orchestrator: string; ai: string; whatsapp: string; demo: boolean };
  details: Record<string, string | null>;
}
const SysCtx = createContext<SystemInfo | null>(null);
export const useSystem = () => useContext(SysCtx);

const NAV = [
  { href: "/painel", label: "Visão geral", icon: LayoutDashboard },
  { href: "/painel/ordens", label: "Ordens de serviço", icon: ClipboardList },
  { href: "/painel/quadro", label: "Quadro operacional", icon: KanbanSquare },
  { href: "/painel/equipe", label: "Equipe", icon: Users },
  { href: "/painel/automacoes", label: "Automações", icon: Workflow },
  { href: "/painel/historico", label: "Histórico", icon: History },
  { href: "/painel/integracoes", label: "Integrações", icon: PlugZap },
];

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ShellInner>{children}</ShellInner>
    </ToastProvider>
  );
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const toast = useToast();
  const { data: sys } = useApi<SystemInfo>("/api/system");
  const [mobile, setMobile] = useState(false);
  const [creating, setCreating] = useState(false);

  const newTest = async () => {
    setCreating(true);
    try {
      const r = await apiSend<{ order_id: string; protocol: string }>("/api/demo/test-request", "POST");
      toast("ok", `Solicitação de teste ${r.protocol} criada. Acompanhe a automação.`);
      router.push(`/painel/ordens/${r.order_id}?acompanhar=1`);
    } catch (e) {
      toast("err", (e as Error).message);
    } finally {
      setCreating(false);
    }
  };
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const nav = (
    <nav className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/painel" ? path === "/painel" : path.startsWith(href);
        return (
          <Link key={href} href={href} onClick={() => setMobile(false)}
            className={cn("group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition",
              active ? "bg-white/[.08] text-soft" : "text-soft/55 hover:bg-white/[.04] hover:text-soft")}>
            <Icon size={16} className={active ? "text-lime" : ""} />
            {label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <SysCtx.Provider value={sys}>
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className={cn("fixed inset-y-0 left-0 z-40 w-60 flex-col bg-carbon p-3 lg:flex", mobile ? "flex" : "hidden")}>
          <div className="mb-6 flex items-center justify-between px-2 pt-2">
            <Link href="/painel" className="block">
              <div className="font-display text-[15px] font-semibold tracking-tight text-soft">SMART<span className="text-lime">·</span>OPERATIONS</div>
              <div className="text-[10px] uppercase tracking-[.18em] text-soft/40">by MODUS.FLOW</div>
            </Link>
            <button className="text-soft/60 lg:hidden" onClick={() => setMobile(false)} aria-label="Fechar menu"><X size={18} /></button>
          </div>
          {nav}
          <div className="mt-auto space-y-3 px-1">
            {sys?.integrations.demo && (
              <div className="rounded-lg border border-lime/20 bg-lime/[.06] p-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-lime"><FlaskConical size={13} /> Modo demonstração</div>
                <p className="mt-1 text-[11px] leading-relaxed text-soft/50">Dados fictícios. Notificações simuladas. Nenhuma mensagem real é enviada.</p>
              </div>
            )}
            <div className="flex items-center justify-between rounded-lg px-1.5 py-1">
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-soft">{sys?.user.name ?? "…"}</div>
                <div className="truncate text-[11px] text-soft/40">{sys?.company?.name}</div>
              </div>
              <button onClick={logout} className="rounded p-1.5 text-soft/50 hover:bg-white/5 hover:text-soft" title="Sair"><LogOut size={15} /></button>
            </div>
          </div>
        </aside>
        {mobile && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMobile(false)} />}

        <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-soft/85 px-4 backdrop-blur md:px-8">
            <button className="lg:hidden" onClick={() => setMobile(true)} aria-label="Abrir menu"><Menu size={20} /></button>
            {sys && (
              <div className="hidden items-center gap-1.5 text-[11px] text-graphite md:flex">
                <span>Banco</span><ModeBadge mode={sys.integrations.database === "local" ? "arquivo" : "supabase"} />
                <span className="ml-2">Orquestração</span><ModeBadge mode={sys.integrations.orchestrator} />
                <span className="ml-2">IA</span><ModeBadge mode={sys.integrations.ai} />
                <span className="ml-2">WhatsApp</span><ModeBadge mode={sys.integrations.whatsapp} />
              </div>
            )}
            <div className="ml-auto flex items-center gap-2">
              <Bell_ />
              <Button variant="primary" onClick={newTest} loading={creating}><Plus size={15} /> <span className="hidden sm:inline">Nova solicitação de teste</span><span className="sm:hidden">Teste</span></Button>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 md:p-8">{children}</main>
        </div>
      </div>
    </SysCtx.Provider>
  );
}

function Bell_() {
  const [open, setOpen] = useState(false);
  const { data, reload } = useApi<{ notifications: Notification[] }>("/api/notifications", { poll: 8000 });
  const list = data?.notifications ?? [];
  const unread = list.filter((n) => !n.read).length;
  const toggle = async () => {
    setOpen((o) => !o);
    if (!open && unread) {
      await fetch("/api/notifications", { method: "POST" });
      setTimeout(reload, 800);
    }
  };
  return (
    <div className="relative">
      <button onClick={toggle} className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white hover:border-graphite/50" aria-label="Notificações">
        <Bell size={16} />
        {unread > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-carbon px-1 text-[10px] font-semibold text-lime">{unread}</span>}
      </button>
      {open && (
        <div className="card absolute right-0 top-11 z-50 w-[360px] overflow-hidden shadow-xl animate-slide-up">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-sm font-semibold">Notificações</span>
            <Link href="/painel/historico?tipo=notificacao" onClick={() => setOpen(false)} className="text-xs text-graphite hover:text-ink">Ver todas</Link>
          </div>
          <div className="max-h-[420px] overflow-y-auto scroll-thin">
            {list.slice(0, 25).map((n) => (
              <Link key={n.id} href={n.order_id ? `/painel/ordens/${n.order_id}` : "#"} onClick={() => setOpen(false)} className="block border-b border-line/70 px-4 py-2.5 hover:bg-soft">
                <div className="flex items-center gap-1.5">
                  <ModeBadge mode={n.mode} />
                  <span className="text-[11px] text-graphite">{n.recipient_type} · {n.recipient_name}</span>
                  <span className="ml-auto text-[11px] text-graphite">{timeAgo(n.created_at)}</span>
                </div>
                <p className={cn("mt-1 line-clamp-2 text-xs", n.status === "falhou" ? "text-red-700" : "text-ink")}>{n.status === "falhou" ? `Falhou: ${n.error}` : n.message}</p>
              </Link>
            ))}
            {!list.length && <p className="p-6 text-center text-sm text-graphite">Nenhuma notificação.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
