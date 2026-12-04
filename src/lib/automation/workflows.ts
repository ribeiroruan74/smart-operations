/** Catálogo dos 8 workflows (mesmos nomes/paths dos JSON em /n8n/workflows). */
export const WORKFLOWS = [
  { key: "recebimento", n: 1, name: "01 · Recebimento de solicitação", event: "request.created", path: "so-recebimento", trigger: "Formulário público enviado", action: "Valida a solicitação, confirma o recebimento ao cliente e avisa o gestor" },
  { key: "classificacao", n: 2, name: "02 · Classificação inteligente", event: "order.classify", path: "so-classificacao", trigger: "Solicitação registrada", action: "Classifica categoria, urgência, resumo e lacunas (OpenAI ou regras)" },
  { key: "distribuicao", n: 3, name: "03 · Distribuição de tarefas", event: "order.distribute", path: "so-distribuicao", trigger: "Classificação concluída", action: "Sugere responsável por especialidade, disponibilidade e carga; pede aprovação" },
  { key: "notificacao_equipe", n: 4, name: "04 · Notificação da equipe", event: "order.assigned", path: "so-notificacao-equipe", trigger: "Ordem atribuída/reatribuída", action: "Avisa o profissional responsável (WhatsApp)" },
  { key: "atualizacao_status", n: 5, name: "05 · Atualização de status", event: "order.status_changed", path: "so-atualizacao-status", trigger: "Status alterado (painel ou Kanban)", action: "Registra a mudança e decide a comunicação ao cliente" },
  { key: "comunicacao_cliente", n: 6, name: "06 · Comunicação ao cliente", event: "client.notify", path: "so-comunicacao-cliente", trigger: "Mudança de status relevante", action: "Envia mensagem ao cliente (WhatsApp)" },
  { key: "conclusao", n: 7, name: "07 · Conclusão da ordem", event: "order.completed", path: "so-conclusao", trigger: "Ordem concluída", action: "Registra duração, atualiza indicadores e encerra o ciclo" },
  { key: "tratamento_erros", n: 8, name: "08 · Tratamento de erros", event: "automation.failed", path: "so-tratamento-erros", trigger: "Falha após retentativas", action: "Registra o erro, alerta o gestor e mantém a ordem rastreável" },
] as const;

export type WorkflowKey = (typeof WORKFLOWS)[number]["key"];
export type EventType = (typeof WORKFLOWS)[number]["event"];

export const workflowByEvent = (event: string) => WORKFLOWS.find((w) => w.event === event);
export const workflowByKey = (key: string) => WORKFLOWS.find((w) => w.key === key);
