#!/usr/bin/env node
/**
 * Carrega os dados de demonstração no Supabase (usa .data/db.json gerado pelo modo local).
 * Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/load-demo-supabase.mjs
 */
import fs from "fs";
import { createHash } from "crypto";
import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const db = JSON.parse(fs.readFileSync(process.argv[2] ?? ".data/db.json", "utf8"));
const COMPANY = "00000000-0000-4000-8000-000000000001";
const uuid = (s) => {
  if (!s || /^[0-9a-f-]{36}$/i.test(s)) return s;
  const h = createHash("md5").update("smart-ops:" + s).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const fix = (o, keys) => { const r = { ...o, company_id: COMPANY }; keys.forEach((k) => { if (r[k]) r[k] = uuid(r[k]); }); return r; };
const put = async (table, rows) => {
  const { error } = await sb.from(table).upsert(rows, { ignoreDuplicates: true });
  if (error) throw new Error(`${table}: ${error.message}`);
  console.log(`✔ ${table}: ${rows.length}`);
};
await put("companies", [{ id: COMPANY, slug: "nexo", name: "NEXO SERVIÇOS" }]);
await put("categories", db.categories.map((c) => fix(c, ["id"])));
await put("professionals", db.professionals.map((p) => fix(p, ["id"])));
await put("clients", db.clients.map((c) => fix(c, ["id"])));
await put("service_requests", db.requests.map((r) => fix(r, ["id", "client_id"])));
await put("service_orders", db.orders.map((o) => ({
  ...fix(o, ["id", "request_id", "client_id", "assigned_professional_id", "suggested_professional_id"]),
  classification: o.classification && { ...o.classification, suggested_professional_id: uuid(o.classification.suggested_professional_id) },
})));
await put("history_events", db.history.map((h) => fix(h, ["id", "order_id"])));
await put("notifications", db.notifications.map((n) => fix(n, ["id", "order_id"])));
