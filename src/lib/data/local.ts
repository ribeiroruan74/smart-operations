import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { env } from "@/lib/env";
import { buildSeed, type DB } from "./seed";
import { ConflictError, NotFoundError, type Repo } from "./repo";
import type { WorkflowExecution } from "@/lib/types";
import { uid, nowIso } from "@/lib/utils";

/**
 * Adaptador local (modo demonstração): persiste tudo em um arquivo JSON.
 * Escritas são serializadas por uma fila para evitar corrupção.
 */
const g = globalThis as unknown as { __soDb?: DB; __soQueue?: Promise<unknown> };

function file() {
  return path.join(env.dataDir(), "db.json");
}

async function load(): Promise<DB> {
  if (g.__soDb) return g.__soDb;
  try {
    const raw = await fs.readFile(file(), "utf8");
    g.__soDb = JSON.parse(raw) as DB;
  } catch {
    g.__soDb = buildSeed();
    await persist(g.__soDb);
  }
  return g.__soDb!;
}

async function persist(db: DB) {
  await fs.mkdir(env.dataDir(), { recursive: true });
  const tmp = file() + "." + process.pid + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(db));
  await fs.rename(tmp, file());
}

function tx<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const run = async () => {
    const db = await load();
    const r = await fn(db);
    await persist(db);
    return r;
  };
  const p = (g.__soQueue ?? Promise.resolve()).then(run, run);
  g.__soQueue = p.catch(() => undefined);
  return p;
}
const read = async <T,>(fn: (db: DB) => T) => fn(await load());

const byDateDesc = <T extends { created_at?: string | null; started_at?: string | null }>(a: T, b: T) =>
  (b.created_at ?? b.started_at ?? "").localeCompare(a.created_at ?? a.started_at ?? "");

export const localRepo: Repo = {
  getCompanyBySlug: (slug) => read((db) => db.companies.find((c) => c.slug === slug) ?? null),
  getCompany: (id) => read((db) => db.companies.find((c) => c.id === id) ?? null),
  listCategories: (cid) => read((db) => db.categories.filter((c) => c.company_id === cid)),

  listProfessionals: (cid) => read((db) => db.professionals.filter((p) => p.company_id === cid)),
  getProfessional: (cid, id) => read((db) => db.professionals.find((p) => p.company_id === cid && p.id === id) ?? null),
  updateProfessional: (cid, id, patch) =>
    tx((db) => {
      const p = db.professionals.find((x) => x.company_id === cid && x.id === id);
      if (!p) throw new NotFoundError("Profissional não encontrado");
      Object.assign(p, patch, { id: p.id, company_id: p.company_id });
      return p;
    }),

  upsertClient: (cid, data) =>
    tx((db) => {
      const email = data.email.toLowerCase();
      let c = db.clients.find((x) => x.company_id === cid && x.email.toLowerCase() === email);
      const ts = nowIso();
      if (c) Object.assign(c, data, { email, updated_at: ts });
      else {
        c = { id: uid(), company_id: cid, ...data, email, created_at: ts, updated_at: ts };
        db.clients.push(c);
      }
      return c;
    }),
  getClient: (cid, id) => read((db) => db.clients.find((c) => c.company_id === cid && c.id === id) ?? null),
  listClients: (cid) => read((db) => db.clients.filter((c) => c.company_id === cid)),

  createRequest: (r) =>
    tx((db) => {
      if (db.requests.some((x) => x.protocol === r.protocol)) throw new ConflictError("Protocolo duplicado");
      db.requests.push(r);
      return r;
    }),
  getRequest: (cid, id) => read((db) => db.requests.find((r) => r.company_id === cid && r.id === id) ?? null),
  listRequests: (cid) => read((db) => db.requests.filter((r) => r.company_id === cid).sort(byDateDesc)),

  createOrder: (o) =>
    tx((db) => {
      db.orders.push(o);
      return o;
    }),
  getOrder: (cid, id) => read((db) => db.orders.find((o) => o.company_id === cid && (o.id === id || o.protocol === id)) ?? null),
  listOrders: (cid) => read((db) => db.orders.filter((o) => o.company_id === cid).sort(byDateDesc)),
  updateOrder: (cid, id, patch, expectedVersion) =>
    tx((db) => {
      const o = db.orders.find((x) => x.company_id === cid && x.id === id);
      if (!o) throw new NotFoundError("Ordem não encontrada");
      if (expectedVersion !== undefined && o.version !== expectedVersion)
        throw new ConflictError("A ordem foi alterada por outra pessoa. Recarregue e tente novamente.");
      Object.assign(o, patch, { id: o.id, company_id: o.company_id, version: o.version + 1, updated_at: nowIso() });
      return { ...o };
    }),

  addHistory: (e) => tx((db) => void db.history.push(e)),
  listHistory: (cid, opts = {}) =>
    read((db) =>
      db.history
        .filter((h) => h.company_id === cid && (!opts.orderId || h.order_id === opts.orderId))
        .sort(byDateDesc)
        .slice(0, opts.limit ?? 500),
    ),

  addNotification: (n) => tx((db) => void db.notifications.push(n)),
  listNotifications: (cid, opts = {}) =>
    read((db) =>
      db.notifications
        .filter((n) => n.company_id === cid && (!opts.orderId || n.order_id === opts.orderId))
        .sort(byDateDesc)
        .slice(0, opts.limit ?? 500),
    ),
  markNotificationsRead: (cid) =>
    tx((db) => {
      db.notifications.forEach((n) => {
        if (n.company_id === cid) n.read = true;
      });
    }),

  startExecution: (e) =>
    tx((db) => {
      const existing = db.executions.find((x) => x.company_id === e.company_id && x.event_key === e.event_key);
      if (existing) return { created: false, execution: existing };
      db.executions.push(e);
      return { created: true, execution: e };
    }),
  updateExecution: (cid, id, patch) =>
    tx((db) => {
      const x = db.executions.find((e) => e.company_id === cid && e.id === id);
      if (!x) throw new NotFoundError("Execução não encontrada");
      Object.assign(x, patch);
      return { ...x } as WorkflowExecution;
    }),
  getExecution: (cid, id) => read((db) => db.executions.find((e) => e.company_id === cid && e.id === id) ?? null),
  listExecutions: (cid, opts = {}) =>
    read((db) =>
      db.executions
        .filter((e) => e.company_id === cid && (!opts.orderId || e.order_id === opts.orderId))
        .sort((a, b) => b.started_at.localeCompare(a.started_at))
        .slice(0, opts.limit ?? 500),
    ),

  resetDemo: () =>
    tx((db) => {
      const fresh = buildSeed();
      Object.assign(db, fresh);
    }),
};
