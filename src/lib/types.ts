import type { Availability, OrderStatus, Priority } from "@/config/domain";

export type ID = string;

export interface Company {
  id: ID;
  slug: string;
  name: string;
  created_at: string;
}

export interface Category {
  id: ID;
  company_id: ID;
  slug: string;
  name: string;
  keywords: string[];
  sla_hours: number | null;
}

export interface Client {
  id: ID;
  company_id: ID;
  name: string;
  email: string;
  phone: string;
  company_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: ID;
  name: string;
  mime: string;
  size: number;
  /** caminho interno (arquivo local ou objeto no Storage) — nunca exposto publicamente */
  path: string;
}

export interface ServiceRequest {
  id: ID;
  company_id: ID;
  client_id: ID;
  protocol: string;
  service_type: string;
  description: string;
  address: string;
  urgency: Priority;
  attachments: Attachment[];
  source: "formulario" | "demo";
  created_at: string;
}

export interface Classification {
  engine: "openai" | "regras";
  fallback_reason?: string | null;
  category: string; // slug
  summary: string;
  urgency: Priority;
  attendance_type: string;
  missing_info: string[];
  suggested_professional_id: ID | null;
  suggestion_reason: string;
  confidence: number; // 0..1
  requires_human_review: boolean;
  model?: string | null;
  analyzed_at: string;
}

export interface ServiceOrder {
  id: ID;
  company_id: ID;
  request_id: ID;
  client_id: ID;
  protocol: string;
  title: string;
  description: string;
  category: string | null; // slug
  priority: Priority;
  status: OrderStatus;
  assigned_professional_id: ID | null;
  suggested_professional_id: ID | null;
  classification: Classification | null;
  requires_review: boolean;
  due_at: string | null;
  scheduled_for: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  duration_minutes: number | null; // abertura -> conclusão
  execution_minutes: number | null; // início -> conclusão
  version: number;
  created_at: string;
  updated_at: string;
}

export interface OrderWithRelations extends ServiceOrder {
  client: Client | null;
  request: ServiceRequest | null;
  assigned: Professional | null;
  suggested: Professional | null;
}

export interface Professional {
  id: ID;
  company_id: ID;
  name: string;
  role: string;
  specialties: string[]; // slugs de categoria
  availability: Availability;
  status: "ativo" | "inativo";
  phone: string;
  max_concurrent: number;
  created_at: string;
}

export interface ProfessionalWithStats extends Professional {
  open_orders: number;
  completed_orders: number;
  avg_execution_minutes: number | null;
  on_time_rate: number | null;
}

export type NotificationMode = "real" | "simulado" | "interno";
export type NotificationStatus = "enviada" | "simulada" | "falhou" | "registrada";

export interface Notification {
  id: ID;
  company_id: ID;
  order_id: ID | null;
  recipient_type: "cliente" | "equipe" | "gestor";
  recipient_name: string;
  recipient_contact_masked: string | null;
  channel: "whatsapp" | "painel";
  mode: NotificationMode;
  template: string;
  message: string;
  status: NotificationStatus;
  provider_message_id: string | null;
  error: string | null;
  read: boolean;
  created_at: string;
}

export type HistoryType =
  | "solicitacao"
  | "classificacao"
  | "distribuicao"
  | "aprovacao"
  | "status"
  | "notificacao"
  | "conclusao"
  | "erro"
  | "sistema";

export interface HistoryEvent {
  id: ID;
  company_id: ID;
  order_id: ID | null;
  protocol: string | null;
  type: HistoryType;
  description: string;
  actor: string; // nome do usuário, "Sistema", "n8n", "Formulário público"
  metadata: Record<string, unknown>;
  created_at: string;
}

export type ExecutionStatus = "em_execucao" | "sucesso" | "falhou" | "duplicado";

export interface WorkflowExecution {
  id: ID;
  company_id: ID;
  workflow_key: string;
  event_type: string;
  event_key: string;
  order_id: ID | null;
  protocol: string | null;
  /** Somente IDs e parâmetros técnicos — nunca dados pessoais. */
  payload: Record<string, unknown>;
  mode: "local" | "n8n";
  status: ExecutionStatus;
  attempts: number;
  action_summary: string | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
  duration_ms: number | null;
}

export interface Session {
  uid: string;
  name: string;
  email: string;
  companyId: string;
  role: "admin" | "gestor" | "tecnico";
  exp: number;
}
