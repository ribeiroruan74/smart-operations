"use client";
import { useState } from "react";
import { Database, Workflow, Bot, MessageCircle, RefreshCcw } from "lucide-react";
import { useSystem } from "@/components/shell";
import { Button, ModeBadge, PageHeader, Skeleton, apiSend, useToast } from "@/components/ui";

export default function Integrations() {
  const sys = useSystem();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!sys) return <Skeleton className="h-96" />;
  const i = sys.integrations;

  const cards = [
    {
      icon: Database, name: "Banco de dados", mode: i.database === "supabase" ? "supabase" : "arquivo",
      state: i.database === "supabase" ? "Supabase (Postgres + RLS) conectado" : "Arquivo local de demonstração",
      how: "DATA_PROVIDER=supabase + SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY. Rode as migrações em /supabase.",
    },
    {
      icon: Workflow, name: "Orquestração n8n", mode: i.orchestrator,
      state: i.orchestrator === "n8n" ? `Eventos enviados para ${sys.details.n8n_base_url}` : "Motor interno executando os 8 workflows",
      how: "Importe /n8n/workflows/*.json, configure MODUS_APP_URL e MODUS_TOKEN no n8n e defina N8N_WEBHOOK_BASE_URL + N8N_WEBHOOK_SECRET no app.",
    },
    {
      icon: Bot, name: "Classificação por IA", mode: i.ai,
      state: i.ai === "openai" ? `OpenAI ativo (${sys.details.openai_model})` : "Classificação por regras (sem custo, determinística)",
      how: "Defina OPENAI_API_KEY (e opcionalmente OPENAI_MODEL). Em qualquer falha da IA, o sistema volta às regras e registra o motivo.",
    },
    {
      icon: MessageCircle, name: "WhatsApp Cloud API", mode: i.whatsapp,
      state: i.whatsapp === "real" ? `Envio real ativo${sys.details.whatsapp_template ? ` · template ${sys.details.whatsapp_template}` : ""}` : "Notificações simuladas e exibidas no painel",
      how: "WHATSAPP_ENABLED=true + WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID (+ WHATSAPP_TEMPLATE_NAME para mensagens fora da janela de 24h).",
    },
  ];

  const reset = async () => {
    if (!confirm("Restaurar os dados de demonstração? Todas as alterações feitas no modo demo serão perdidas.")) return;
    setBusy(true);
    try { await apiSend("/api/demo/reset", "POST"); toast("ok", "Dados de demonstração restaurados."); setTimeout(() => location.assign("/painel"), 500); }
    catch (e) { toast("err", (e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader title="Integrações" subtitle="O que está rodando de verdade e o que é simulação. Credenciais ficam apenas em variáveis de ambiente do servidor." />
      <div className="grid gap-3 md:grid-cols-2">
        {cards.map((c) => (
          <div key={c.name} className="card p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-soft"><c.icon size={17} /></div>
              <div className="flex-1"><div className="text-sm font-semibold">{c.name}</div><div className="text-xs text-graphite">{c.state}</div></div>
              <ModeBadge mode={c.mode} />
            </div>
            <p className="mt-4 rounded-lg bg-soft p-3 font-mono text-[11px] leading-relaxed text-graphite">{c.how}</p>
          </div>
        ))}
      </div>
      <div className="card mt-6 p-5">
        <h2 className="text-sm font-semibold">Legenda</h2>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-graphite">
          <span className="flex items-center gap-1.5"><ModeBadge mode="real" /> ação externa real executada</span>
          <span className="flex items-center gap-1.5"><ModeBadge mode="n8n" /> executado pelo n8n</span>
          <span className="flex items-center gap-1.5"><ModeBadge mode="local" /> executado pelo motor interno (lógica real)</span>
          <span className="flex items-center gap-1.5"><ModeBadge mode="simulado" /> nada foi enviado para fora</span>
        </div>
      </div>
      {i.database === "local" && (
        <div className="card mt-6 flex flex-wrap items-center justify-between gap-3 p-5">
          <div><h2 className="text-sm font-semibold">Dados de demonstração</h2><p className="text-xs text-graphite">Restaura clientes, equipe e ordens fictícias da NEXO Serviços.</p></div>
          <Button variant="danger" onClick={reset} loading={busy}><RefreshCcw size={14} /> Restaurar dados demo</Button>
        </div>
      )}
    </div>
  );
}
