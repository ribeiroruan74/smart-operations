// Valida migração + seed + RLS em Postgres embutido (PGlite). Uso: npm i -D @electric-sql/pglite && node scripts/validate-sql.mjs
import { PGlite } from "@electric-sql/pglite";
import fs from "fs";
const db = new PGlite();
const root = new URL("../supabase", import.meta.url).pathname;
// Stubs mínimos do ambiente Supabase
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
create schema storage; create table storage.buckets(id text primary key,name text,public bool,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text); alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name,'/') $$;
grant usage on schema public to authenticated, anon, service_role;
`).catch(e=>{});
await db.exec(`create extension if not exists pgcrypto`).catch(()=>{});
await db.exec(fs.readFileSync(root + "/migrations/20261204000000_smart_operations.sql", "utf8"));
console.log("✔ migração aplicada");
await db.exec(fs.readFileSync(root + "/seed.sql", "utf8"));
console.log("✔ seed aplicado:", (await db.query("select count(*) from professionals")).rows[0]);
// segunda empresa + usuários
await db.exec(`
insert into companies(id,slug,name) values ('00000000-0000-4000-8000-000000000002','outra','Outra Ltda');
insert into auth.users values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into profiles values ('11111111-1111-4111-8111-111111111111','00000000-0000-4000-8000-000000000001','Gestor Nexo','admin',now()),
 ('22222222-2222-4222-8222-222222222222','00000000-0000-4000-8000-000000000002','Gestor Outra','gestor',now());
insert into professionals(company_id,name) values ('00000000-0000-4000-8000-000000000002','Técnico da Outra');
`);
const asUser = async (uid, sql) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${uid}',false);`);
  try { return (await db.query(sql)).rows; } finally { await db.exec("reset role;"); }
};
const n1 = await asUser("11111111-1111-4111-8111-111111111111", "select name from professionals");
const n2 = await asUser("22222222-2222-4222-8222-222222222222", "select name from professionals");
console.log(n1.length === 8 ? "✔" : "✘", "RLS: gestor NEXO vê só os 8 da NEXO", n1.length);
console.log(n2.length === 1 ? "✔" : "✘", "RLS: gestor da Outra vê só 1", n2.length);
await db.exec("set role anon;");
let anonBlocked = false;
try { await db.query("select * from clients"); } catch { anonBlocked = true; }
await db.exec("reset role;");
console.log(anonBlocked ? "✔" : "✘", "anon sem acesso a clients");
// cross-tenant insert bloqueado
let cross = false;
try { await asUser("22222222-2222-4222-8222-222222222222", "insert into clients(company_id,name,email,phone) values ('00000000-0000-4000-8000-000000000001','Invasor','x@y.com','1')"); } catch { cross = true; }
console.log(cross ? "✔" : "✘", "RLS: inserção em outra empresa bloqueada");
// constraint assignee + unique event_key
let chk = false;
const cid='00000000-0000-4000-8000-000000000001';
await db.exec(`insert into clients(id,company_id,name,email,phone) values ('33333333-3333-4333-8333-333333333333','${cid}','Cliente','c@ex.com','81')`);
await db.exec(`insert into service_requests(id,company_id,client_id,protocol,service_type,description,address,urgency) values ('44444444-4444-4444-8444-444444444444','${cid}','33333333-3333-4333-8333-333333333333','NEX-1','Limpeza','descricao bem longa aqui','Rua 1','media')`);
try { await db.exec(`insert into service_orders(company_id,request_id,client_id,protocol,title,description,priority,status) values ('${cid}','44444444-4444-4444-8444-444444444444','33333333-3333-4333-8333-333333333333','NEX-1','t','d','media','em_execucao')`); } catch { chk = true; }
console.log(chk ? "✔" : "✘", "Constraint: execução sem responsável bloqueada");
await db.exec(`insert into workflow_executions(company_id,workflow_key,event_type,event_key,mode,status) values ('${cid}','a','b','k1','local','sucesso')`);
let dup = false;
try { await db.exec(`insert into workflow_executions(company_id,workflow_key,event_type,event_key,mode,status) values ('${cid}','a','b','k1','local','sucesso')`); } catch (e) { dup = e.code === "23505"; }
console.log(dup ? "✔" : "✘", "Idempotência: event_key duplicado rejeitado (23505)");
let imm = false;
await db.exec(`insert into history_events(company_id,type,description,actor) values ('${cid}','sistema','x','y')`);
try { await db.exec("delete from history_events"); } catch { imm = true; }
console.log(imm ? "✔" : "✘", "Histórico imutável");
