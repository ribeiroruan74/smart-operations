import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { ConflictError, NotFoundError, type Repo } from "./repo";
import type { WorkflowExecution } from "@/lib/types";
import { nowIso } from "@/lib/utils";

/**
 * Adaptador Supabase. Roda SOMENTE no servidor com a chave service_role
 * (ignora RLS), por isso TODA consulta filtra explicitamente por company_id
 * obtido da sessão autenticada. RLS protege qualquer acesso direto com a chave anon.
 */
let client: SupabaseClient | null = null;
function sb() {
  if (!client) {
    const url = env.supabaseUrl();
    const key = env.supabaseServiceKey();
    if (!url || !key) throw new Error("SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórias com DATA_PROVIDER=supabase");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ok(r: { data: unknown; error: { message: string; code?: string } | null }): any {
  if (r.error) {
    if (r.error.code === "23505") throw new ConflictError(r.error.message);
    throw new Error(r.error.message);
  }
  return r.data;
}

export const supabaseRepo: Repo = {
  async getCompanyBySlug(slug) {
    return ok(await sb().from("companies").select("*").eq("slug", slug).maybeSingle());
  },
  async getCompany(id) {
    return ok(await sb().from("companies").select("*").eq("id", id).maybeSingle());
  },
  async listCategories(cid) {
    return ok(await sb().from("categories").select("*").eq("company_id", cid).order("name"));
  },

  async listProfessionals(cid) {
    return ok(await sb().from("professionals").select("*").eq("company_id", cid).order("name"));
  },
  async getProfessional(cid, id) {
    return ok(await sb().from("professionals").select("*").eq("company_id", cid).eq("id", id).maybeSingle());
  },
  async updateProfessional(cid, id, patch) {
    const { id: _i, company_id: _c, created_at: _cr, ...rest } = patch;
    const r = ok(await sb().from("professionals").update(rest).eq("company_id", cid).eq("id", id).select().maybeSingle());
    if (!r) throw new NotFoundError("Profissional não encontrado");
    return r;
  },

  async upsertClient(cid, data) {
    const row = { ...data, email: data.email.toLowerCase(), company_id: cid, updated_at: nowIso() };
    return ok(await sb().from("clients").upsert(row, { onConflict: "company_id,email" }).select().single());
  },
  async getClient(cid, id) {
    return ok(await sb().from("clients").select("*").eq("company_id", cid).eq("id", id).maybeSingle());
  },
  async listClients(cid) {
    return ok(await sb().from("clients").select("*").eq("company_id", cid));
  },

  async createRequest(r) {
    return ok(await sb().from("service_requests").insert(r).select().single());
  },
  async getRequest(cid, id) {
    return ok(await sb().from("service_requests").select("*").eq("company_id", cid).eq("id", id).maybeSingle());
  },
  async listRequests(cid) {
    return ok(await sb().from("service_requests").select("*").eq("company_id", cid).order("created_at", { ascending: false }));
  },

  async createOrder(o) {
    return ok(await sb().from("service_orders").insert(o).select().single());
  },
  async getOrder(cid, id) {
    const isUuid = /^[0-9a-f-]{36}$/i.test(id);
    const q = sb().from("service_orders").select("*").eq("company_id", cid);
    return ok(await (isUuid ? q.eq("id", id) : q.eq("protocol", id)).maybeSingle());
  },
  async listOrders(cid) {
    return ok(await sb().from("service_orders").select("*").eq("company_id", cid).order("created_at", { ascending: false }).limit(2000));
  },
  async updateOrder(cid, id, patch, expectedVersion) {
    const current = await this.getOrder(cid, id);
    if (!current) throw new NotFoundError("Ordem não encontrada");
    if (expectedVersion !== undefined && current.version !== expectedVersion)
      throw new ConflictError("A ordem foi alterada por outra pessoa. Recarregue e tente novamente.");
    const { id: _i, company_id: _c, created_at: _cr, version: _v, ...rest } = patch;
    // Concorrência otimista: só atualiza se a versão ainda for a mesma.
    const r = ok(
      await sb()
        .from("service_orders")
        .update({ ...rest, version: current.version + 1, updated_at: nowIso() })
        .eq("company_id", cid)
        .eq("id", current.id)
        .eq("version", current.version)
        .select()
        .maybeSingle(),
    );
    if (!r) throw new ConflictError("A ordem foi alterada simultaneamente. Tente novamente.");
    return r;
  },

  async addHistory(e) {
    ok(await sb().from("history_events").insert(e));
  },
  async listHistory(cid, opts = {}) {
    let q = sb().from("history_events").select("*").eq("company_id", cid);
    if (opts.orderId) q = q.eq("order_id", opts.orderId);
    return ok(await q.order("created_at", { ascending: false }).limit(opts.limit ?? 500));
  },

  async addNotification(n) {
    ok(await sb().from("notifications").insert(n));
  },
  async listNotifications(cid, opts = {}) {
    let q = sb().from("notifications").select("*").eq("company_id", cid);
    if (opts.orderId) q = q.eq("order_id", opts.orderId);
    return ok(await q.order("created_at", { ascending: false }).limit(opts.limit ?? 500));
  },
  async markNotificationsRead(cid) {
    ok(await sb().from("notifications").update({ read: true }).eq("company_id", cid).eq("read", false));
  },

  async startExecution(e) {
    const r = await sb().from("workflow_executions").insert(e).select().single();
    if (r.error?.code === "23505") {
      const existing = ok(
        await sb().from("workflow_executions").select("*").eq("company_id", e.company_id).eq("event_key", e.event_key).single(),
      );
      return { created: false, execution: existing as WorkflowExecution };
    }
    return { created: true, execution: ok(r) as WorkflowExecution };
  },
  async updateExecution(cid, id, patch) {
    return ok(await sb().from("workflow_executions").update(patch).eq("company_id", cid).eq("id", id).select().single());
  },
  async getExecution(cid, id) {
    return ok(await sb().from("workflow_executions").select("*").eq("company_id", cid).eq("id", id).maybeSingle());
  },
  async listExecutions(cid, opts = {}) {
    let q = sb().from("workflow_executions").select("*").eq("company_id", cid);
    if (opts.orderId) q = q.eq("order_id", opts.orderId);
    return ok(await q.order("started_at", { ascending: false }).limit(opts.limit ?? 500));
  },
};

/** Storage privado para anexos (Supabase). */
export async function supabaseUpload(pathKey: string, bytes: ArrayBuffer, mime: string) {
  const r = await sb().storage.from(env.supabaseBucket()).upload(pathKey, bytes, { contentType: mime, upsert: false });
  if (r.error) throw new Error(r.error.message);
}
export async function supabaseDownload(pathKey: string) {
  const r = await sb().storage.from(env.supabaseBucket()).download(pathKey);
  if (r.error) throw new Error(r.error.message);
  return Buffer.from(await r.data.arrayBuffer());
}

/** Login do painel via Supabase Auth + perfil (empresa/papel). */
export async function supabaseSignIn(email: string, password: string) {
  const anon = createClient(env.supabaseUrl(), env.supabaseAnonKey(), { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.user) return null;
  const profile = ok(
    await sb().from("profiles").select("company_id, role, full_name").eq("user_id", data.user.id).maybeSingle(),
  ) as { company_id: string; role: "admin" | "gestor" | "tecnico"; full_name: string } | null;
  if (!profile) return null;
  return { uid: data.user.id, email: data.user.email ?? email, name: profile.full_name, companyId: profile.company_id, role: profile.role };
}
