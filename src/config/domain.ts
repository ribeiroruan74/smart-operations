/**
 * Configuração de domínio — ponto único para adaptar o sistema a outra empresa/segmento.
 * Categorias, SLA, especialidades e textos ficam aqui e nas tabelas do banco
 * (categories / professionals), nunca espalhados pelos componentes.
 */

export const STATUSES = [
  "recebida",
  "em_analise",
  "aguardando_aprovacao",
  "agendada",
  "em_execucao",
  "aguardando_material",
  "concluida",
  "cancelada",
] as const;
export type OrderStatus = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  recebida: "Recebida",
  em_analise: "Em análise",
  aguardando_aprovacao: "Aguardando aprovação",
  agendada: "Agendada",
  em_execucao: "Em execução",
  aguardando_material: "Aguardando material",
  concluida: "Concluída",
  cancelada: "Cancelada",
};

export const FINAL_STATUSES: OrderStatus[] = ["concluida", "cancelada"];
export const PENDING_STATUSES: OrderStatus[] = [
  "recebida",
  "em_analise",
  "aguardando_aprovacao",
  "agendada",
  "aguardando_material",
];

export const PRIORITIES = ["baixa", "media", "alta", "critica"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  critica: "Crítica",
};
/** Prazo (SLA) em horas por prioridade */
export const SLA_HOURS: Record<Priority, number> = { critica: 4, alta: 24, media: 72, baixa: 168 };

export const AVAILABILITY = ["disponivel", "em_campo", "ausente"] as const;
export type Availability = (typeof AVAILABILITY)[number];
export const AVAILABILITY_LABEL: Record<Availability, string> = {
  disponivel: "Disponível",
  em_campo: "Em campo",
  ausente: "Ausente",
};

/** Categorias padrão (seed). Em produção vivem na tabela `categories`. */
export const DEFAULT_CATEGORIES: {
  slug: string;
  name: string;
  keywords: string[];
  sla_hours?: number;
}[] = [
  {
    slug: "eletrica",
    name: "Elétrica",
    keywords: ["energia", "tomada", "disjuntor", "curto", "fiação", "fio", "luz", "lâmpada", "lampada", "quadro elétrico", "faísca", "faisca", "choque", "elétric", "eletric", "queda de energia"],
  },
  {
    slug: "hidraulica",
    name: "Hidráulica",
    keywords: ["vazamento", "cano", "torneira", "água", "agua", "esgoto", "entupi", "descarga", "infiltra", "registro", "caixa d", "bomba", "pia", "ralo"],
  },
  {
    slug: "climatizacao",
    name: "Climatização",
    keywords: ["ar-condicionado", "ar condicionado", "split", "climatiza", "refrigera", "gelando", "não gela", "nao gela", "evaporadora", "condensadora", "ventila", "pmoc"],
  },
  {
    slug: "limpeza",
    name: "Limpeza",
    keywords: ["limpeza", "higieniza", "faxina", "carpete", "vidro", "pós-obra", "pos-obra", "lixo", "sujeira", "dedetiza"],
  },
  {
    slug: "instalacao",
    name: "Instalações",
    keywords: ["instala", "montagem", "montar", "fixar", "suporte", "divisória", "divisoria", "persiana", "câmera", "camera", "nova tomada"],
  },
  {
    slug: "ti_redes",
    name: "TI e Redes",
    keywords: ["internet", "rede", "wi-fi", "wifi", "roteador", "computador", "impressora", "servidor", "cabo de rede", "sistema", "switch", "notebook"],
  },
  {
    slug: "manutencao_predial",
    name: "Manutenção predial",
    keywords: ["porta", "fechadura", "pintura", "parede", "piso", "telhado", "goteira", "reboco", "forro", "janela", "portão", "portao"],
  },
];

/** Palavras que elevam a urgência na classificação por regras */
export const CRITICAL_KEYWORDS = [
  "incêndio", "incendio", "fumaça", "fumaca", "faísca", "faisca", "curto-circuito", "curto circuito",
  "choque", "alagamento", "alagando", "inundação", "inundacao", "gás", "vazamento de gás", "risco",
];
export const HIGH_KEYWORDS = [
  "urgente", "parado", "parada", "sem energia", "sem água", "sem agua", "vazamento", "não funciona",
  "nao funciona", "queda", "travado", "produção", "producao", "clientes", "servidor fora",
];

export const SERVICE_TYPES = [
  "Manutenção corretiva",
  "Manutenção preventiva",
  "Instalação",
  "Limpeza",
  "Suporte técnico",
  "Outro",
];

export const ATTENDANCE_TYPES = [
  "Visita técnica emergencial",
  "Visita técnica agendada",
  "Atendimento remoto",
  "Orçamento prévio + visita",
] as const;
