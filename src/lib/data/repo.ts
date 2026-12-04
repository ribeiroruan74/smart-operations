import type {
  Category, Client, Company, HistoryEvent, Notification, Professional, ServiceOrder,
  ServiceRequest, WorkflowExecution, ID,
} from "@/lib/types";

/**
 * Contrato único de acesso a dados. Todas as operações recebem company_id:
 * a separação por empresa é aplicada aqui (e reforçada por RLS no Supabase).
 */
export interface Repo {
  getCompanyBySlug(slug: string): Promise<Company | null>;
  getCompany(id: ID): Promise<Company | null>;

  listCategories(companyId: ID): Promise<Category[]>;

  listProfessionals(companyId: ID): Promise<Professional[]>;
  getProfessional(companyId: ID, id: ID): Promise<Professional | null>;
  updateProfessional(companyId: ID, id: ID, patch: Partial<Professional>): Promise<Professional>;

  upsertClient(companyId: ID, data: Pick<Client, "name" | "email" | "phone" | "company_name">): Promise<Client>;
  getClient(companyId: ID, id: ID): Promise<Client | null>;
  listClients(companyId: ID): Promise<Client[]>;

  createRequest(r: ServiceRequest): Promise<ServiceRequest>;
  getRequest(companyId: ID, id: ID): Promise<ServiceRequest | null>;
  listRequests(companyId: ID): Promise<ServiceRequest[]>;

  createOrder(o: ServiceOrder): Promise<ServiceOrder>;
  getOrder(companyId: ID, id: ID): Promise<ServiceOrder | null>;
  listOrders(companyId: ID): Promise<ServiceOrder[]>;
  /** Atualização com controle de concorrência otimista (version). */
  updateOrder(companyId: ID, id: ID, patch: Partial<ServiceOrder>, expectedVersion?: number): Promise<ServiceOrder>;

  addHistory(e: HistoryEvent): Promise<void>;
  listHistory(companyId: ID, opts?: { orderId?: ID; limit?: number }): Promise<HistoryEvent[]>;

  addNotification(n: Notification): Promise<void>;
  listNotifications(companyId: ID, opts?: { orderId?: ID; limit?: number }): Promise<Notification[]>;
  markNotificationsRead(companyId: ID): Promise<void>;

  /**
   * Registra o início de uma execução. Se já existir execução com o mesmo
   * event_key (evento duplicado), retorna { created:false, execution: existente }.
   */
  startExecution(e: WorkflowExecution): Promise<{ created: boolean; execution: WorkflowExecution }>;
  updateExecution(companyId: ID, id: ID, patch: Partial<WorkflowExecution>): Promise<WorkflowExecution>;
  getExecution(companyId: ID, id: ID): Promise<WorkflowExecution | null>;
  listExecutions(companyId: ID, opts?: { orderId?: ID; limit?: number }): Promise<WorkflowExecution[]>;

  /** Somente modo demonstração */
  resetDemo?(): Promise<void>;
}

export class ConflictError extends Error {
  status = 409;
}
export class NotFoundError extends Error {
  status = 404;
}
