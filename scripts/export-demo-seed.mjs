#!/usr/bin/env node
/**
 * Converte os dados de demonstração (.data/db.json, gerado pelo modo local)
 * em SQL para o Supabase: supabase/demo-data.sql. IDs viram UUIDs determinísticos.
 * Uso: inicie o app em modo local uma vez (gera .data/db.json) e rode este script.
 */
import fs from "fs";
import { createHash } from "crypto";
const db = JSON.parse(fs.readFileSync(process.argv[2] ?? ".data/db.json", "utf8"));
const COMPANY = "00000000-0000-4000-8000-000000000001";
const uuid = (s) => {
  if (/^[0-9a-f-]{36}$/i.test(s)) return s;
  const h = createHash("md5").update("smart-ops:" + s).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const JSONB = new Set(["attachments", "metadata", "classification"]);
const q = (v, col) => JSONB.has(col) ? (v == null ? "null" : `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`) : v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v)
  : Array.isArray(v) && v.every((x) => typeof x === "string") ? `array[${v.map(q).join(",")}]::text[]`
  : typeof v === "object" ? `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb` : `'${String(v).replace(/'/g, "''")}'`;
const ins = (table, rows, cols) => rows.length ? `insert into public.${table} (${cols.join(",")}) values\n${rows.map((r) => `(${cols.map((c) => q(r[c], c)).join(",")})`).join(",\n")}\non conflict do nothing;\n` : "";
const fix = (o, keys) => { const r = { ...o, company_id: COMPANY }; keys.forEach((k) => { if (r[k]) r[k] = uuid(r[k]); }); return r; };

const pros = db.professionals.map((p) => fix(p, ["id"]));
const cls = (c) => c && { ...c, suggested_professional_id: c.suggested_professional_id ? uuid(c.suggested_professional_id) : null };
let sql = `-- Dados de demonstração NEXO SERVIÇOS (fictícios). Gerado por scripts/export-demo-seed.mjs\n`;
sql += `insert into public.companies (id, slug, name) values ('${COMPANY}','nexo','NEXO SERVIÇOS') on conflict (slug) do nothing;\n`;
sql += ins("categories", db.categories.map((c) => fix(c, ["id"])), ["id", "company_id", "slug", "name", "keywords", "sla_hours"]);
sql += ins("professionals", pros, ["id", "company_id", "name", "role", "specialties", "availability", "status", "phone", "max_concurrent", "created_at"]);
sql += ins("clients", db.clients.map((c) => fix(c, ["id"])), ["id", "company_id", "name", "email", "phone", "company_name", "created_at", "updated_at"]);
sql += ins("service_requests", db.requests.map((r) => fix(r, ["id", "client_id"])), ["id", "company_id", "client_id", "protocol", "service_type", "description", "address", "urgency", "attachments", "source", "created_at"]);
sql += ins("service_orders", db.orders.map((o) => ({ ...fix(o, ["id", "request_id", "client_id", "assigned_professional_id", "suggested_professional_id"]), classification: cls(o.classification) })),
  ["id", "company_id", "request_id", "client_id", "protocol", "title", "description", "category", "priority", "status", "assigned_professional_id", "suggested_professional_id", "classification", "requires_review", "due_at", "scheduled_for", "started_at", "completed_at", "cancelled_at", "duration_minutes", "execution_minutes", "version", "created_at", "updated_at"]);
sql += ins("history_events", db.history.map((h) => fix(h, ["id", "order_id"])), ["id", "company_id", "order_id", "protocol", "type", "description", "actor", "metadata", "created_at"]);
sql += ins("notifications", db.notifications.map((n) => fix(n, ["id", "order_id"])), ["id", "company_id", "order_id", "recipient_type", "recipient_name", "recipient_contact_masked", "channel", "mode", "template", "message", "status", "provider_message_id", "error", "read", "created_at"]);
fs.writeFileSync("supabase/demo-data.sql", sql);
console.log("supabase/demo-data.sql", (sql.length / 1024).toFixed(1), "KB");
