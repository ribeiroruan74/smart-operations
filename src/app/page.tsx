import Link from "next/link";
import { ArrowRight, Inbox, Bot, Users, Bell, CheckCircle2, LayoutDashboard } from "lucide-react";

const STEPS = [
  { icon: Inbox, t: "Recebimento", d: "Formulário público gera protocolo, registra e aciona o fluxo." },
  { icon: Bot, t: "Análise inteligente", d: "IA (ou regras) classifica, resume e aponta lacunas." },
  { icon: Users, t: "Distribuição", d: "Sugere o técnico certo — o gestor revisa e aprova." },
  { icon: Bell, t: "Notificações", d: "Cliente e equipe avisados a cada etapa, via WhatsApp." },
  { icon: CheckCircle2, t: "Conclusão", d: "Duração registrada, indicadores e histórico atualizados." },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-carbon text-soft">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div>
          <div className="font-display text-base font-semibold">SMART<span className="text-lime">·</span>OPERATIONS</div>
          <div className="text-[10px] uppercase tracking-[.2em] text-soft/40">by MODUS.FLOW</div>
        </div>
        <Link href="/login" className="rounded-lg border border-white/15 px-4 py-2 text-sm hover:border-white/40">Entrar no painel</Link>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-14">
        <p className="inline-flex items-center gap-2 rounded-full border border-lime/25 bg-lime/[.06] px-3 py-1 text-xs text-lime">Demonstração · NEXO Serviços (empresa fictícia)</p>
        <h1 className="mt-6 max-w-3xl text-4xl font-semibold leading-[1.05] md:text-6xl">
          Da solicitação à conclusão, <span className="text-lime">sem trabalho manual</span>.
        </h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-soft/60">
          Automação operacional de ponta a ponta para empresas de serviços técnicos: triagem inteligente, distribuição, ordens de serviço, notificações e indicadores — orquestrados por n8n.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/solicitar" className="inline-flex h-11 items-center gap-2 rounded-lg bg-lime px-5 text-sm font-semibold text-carbon hover:bg-lime-dim">Abrir uma solicitação <ArrowRight size={16} /></Link>
          <Link href="/login?demo=1" className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 px-5 text-sm hover:border-white/40"><LayoutDashboard size={16} /> Ver o painel de operações</Link>
        </div>

        <div className="mt-20 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 md:grid-cols-5">
          {STEPS.map((s, i) => (
            <div key={s.t} className="bg-carbon p-5">
              <div className="flex items-center justify-between">
                <s.icon size={18} className="text-lime" />
                <span className="font-mono text-[10px] text-soft/30">0{i + 1}</span>
              </div>
              <div className="mt-6 text-sm font-semibold">{s.t}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-soft/50">{s.d}</p>
            </div>
          ))}
        </div>
      </main>
      <footer className="border-t border-white/10 py-6 text-center text-xs text-soft/35">© MODUS.FLOW — Automação de processos empresariais</footer>
    </div>
  );
}
