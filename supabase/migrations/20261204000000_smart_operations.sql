-- =====================================================================
-- SMART OPERATIONS — MODUS.FLOW
-- Esquema multiempresa com Row Level Security (Supabase / Postgres 15+)
-- Segue a documentação atual do Supabase: RLS em todas as tabelas expostas,
-- GRANTs explícitos por papel, (select auth.uid()) nas políticas,
-- funções security definer em schema não exposto e índices nas colunas das políticas.
-- =====================================================================

-- gen_random_uuid() é nativo no Postgres 13+ (não requer pgcrypto)
create schema if not exists private;

-- ---------- Tipos ----------
do $$ begin
  create type public.order_status as enum ('recebida','em_analise','aguardando_aprovacao','agendada','em_execucao','aguardando_material','concluida','cancelada');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.priority as enum ('baixa','media','alta','critica');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.app_role as enum ('admin','gestor','tecnico');
exception when duplicate_object then null; end $$;

-- ---------- Empresas e perfis ----------
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 2 and 120),
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  full_name text not null,
  role public.app_role not null default 'gestor',
  created_at timestamptz not null default now()
);
create index if not exists profiles_company_idx on public.profiles(company_id);

-- Empresa do usuário logado (security definer, fora do schema exposto)
create or replace function private.current_company_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select company_id from public.profiles where user_id = (select auth.uid())
$$;
create or replace function private.current_role()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where user_id = (select auth.uid())
$$;
grant usage on schema private to authenticated;
grant execute on function private.current_company_id() to authenticated;
grant execute on function private.current_role() to authenticated;

-- ---------- Cadastros ----------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  slug text not null,
  name text not null,
  keywords text[] not null default '{}',
  sla_hours int check (sla_hours is null or sla_hours > 0),
  unique (company_id, slug)
);

create table if not exists public.professionals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  role text not null default '',
  specialties text[] not null default '{}',
  availability text not null default 'disponivel' check (availability in ('disponivel','em_campo','ausente')),
  status text not null default 'ativo' check (status in ('ativo','inativo')),
  phone text not null default '',
  max_concurrent int not null default 4 check (max_concurrent between 1 and 20),
  created_at timestamptz not null default now()
);
create index if not exists professionals_company_idx on public.professionals(company_id);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null,
  company_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, email)
);

-- ---------- Solicitações e ordens ----------
create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete restrict,
  protocol text not null unique,
  service_type text not null,
  description text not null check (char_length(description) between 15 and 3000),
  address text not null,
  urgency public.priority not null,
  attachments jsonb not null default '[]'::jsonb,
  source text not null default 'formulario' check (source in ('formulario','demo')),
  created_at timestamptz not null default now()
);
create index if not exists requests_company_idx on public.service_requests(company_id, created_at desc);

create table if not exists public.service_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  request_id uuid not null unique references public.service_requests(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete restrict,
  protocol text not null unique,
  title text not null,
  description text not null,
  category text,
  priority public.priority not null,
  status public.order_status not null default 'recebida',
  assigned_professional_id uuid references public.professionals(id) on delete set null,
  suggested_professional_id uuid references public.professionals(id) on delete set null,
  classification jsonb,
  requires_review boolean not null default true,
  due_at timestamptz,
  scheduled_for timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  duration_minutes int,
  execution_minutes int,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Regras de integridade: execução/conclusão exigem responsável
  constraint orders_assignee_required check (
    status in ('recebida','em_analise','aguardando_aprovacao','cancelada') or assigned_professional_id is not null
  ),
  constraint orders_completed_has_date check (status <> 'concluida' or completed_at is not null)
);
create index if not exists orders_company_status_idx on public.service_orders(company_id, status);
create index if not exists orders_company_created_idx on public.service_orders(company_id, created_at desc);
create index if not exists orders_assigned_idx on public.service_orders(assigned_professional_id);

-- ---------- Notificações, histórico, execuções ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  order_id uuid references public.service_orders(id) on delete cascade,
  recipient_type text not null check (recipient_type in ('cliente','equipe','gestor')),
  recipient_name text not null,
  recipient_contact_masked text,
  channel text not null check (channel in ('whatsapp','painel')),
  mode text not null check (mode in ('real','simulado','interno')),
  template text not null,
  message text not null,
  status text not null check (status in ('enviada','simulada','falhou','registrada')),
  provider_message_id text,
  error text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_company_idx on public.notifications(company_id, created_at desc);
create index if not exists notifications_order_idx on public.notifications(order_id);

create table if not exists public.history_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  order_id uuid references public.service_orders(id) on delete cascade,
  protocol text,
  type text not null check (type in ('solicitacao','classificacao','distribuicao','aprovacao','status','notificacao','conclusao','erro','sistema')),
  description text not null,
  actor text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists history_company_idx on public.history_events(company_id, created_at desc);
create index if not exists history_order_idx on public.history_events(order_id);

create table if not exists public.workflow_executions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  workflow_key text not null,
  event_type text not null,
  event_key text not null,
  -- order_id sem FK: execuções que falham para ordens inexistentes também precisam ser registradas
  order_id text,
  protocol text,
  payload jsonb not null default '{}'::jsonb,
  mode text not null check (mode in ('local','n8n')),
  status text not null check (status in ('em_execucao','sucesso','falhou','duplicado')),
  attempts int not null default 0,
  action_summary text,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_ms int,
  -- Prevenção de eventos duplicados
  unique (company_id, event_key)
);
create index if not exists executions_company_idx on public.workflow_executions(company_id, started_at desc);
create index if not exists executions_order_idx on public.workflow_executions(order_id);

-- ---------- Timestamps automáticos ----------
create or replace function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists trg_orders_touch on public.service_orders;
create trigger trg_orders_touch before update on public.service_orders for each row execute function private.touch_updated_at();
drop trigger if exists trg_clients_touch on public.clients;
create trigger trg_clients_touch before update on public.clients for each row execute function private.touch_updated_at();

-- Histórico é somente-inserção (auditoria)
create or replace function private.block_history_mutation() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'history_events é somente inserção'; end $$;
drop trigger if exists trg_history_immutable on public.history_events;
create trigger trg_history_immutable before update or delete on public.history_events for each row execute function private.block_history_mutation();

-- =====================================================================
-- ROW LEVEL SECURITY
-- O app acessa com service_role (servidor) e filtra por empresa da sessão.
-- As políticas abaixo protegem QUALQUER acesso com a chave publicável/anon
-- ou com o JWT de um usuário: cada um enxerga apenas a própria empresa.
-- O papel anon não recebe nenhuma permissão: dados de clientes nunca são públicos.
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['companies','profiles','categories','professionals','clients','service_requests','service_orders','notifications','history_events','workflow_executions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

grant select on public.companies, public.profiles to authenticated;
grant select, insert, update on public.categories, public.professionals, public.clients,
  public.service_requests, public.service_orders, public.notifications to authenticated;
grant select, insert on public.history_events to authenticated;
grant select on public.workflow_executions to authenticated;

create policy "empresa: membros leem a própria" on public.companies
  for select to authenticated using (id = (select private.current_company_id()));

create policy "perfis: mesma empresa" on public.profiles
  for select to authenticated using (company_id = (select private.current_company_id()));

-- Políticas padrão por empresa para as tabelas operacionais
do $$
declare t text;
begin
  foreach t in array array['categories','professionals','clients','service_requests','service_orders','notifications']
  loop
    execute format($f$create policy "%1$s: leitura por empresa" on public.%1$I for select to authenticated
      using (company_id = (select private.current_company_id()))$f$, t);
    execute format($f$create policy "%1$s: inclusão por empresa" on public.%1$I for insert to authenticated
      with check (company_id = (select private.current_company_id()))$f$, t);
    execute format($f$create policy "%1$s: edição por empresa" on public.%1$I for update to authenticated
      using (company_id = (select private.current_company_id()))
      with check (company_id = (select private.current_company_id()))$f$, t);
  end loop;
end $$;

-- Cadastros de equipe/categorias: só admin/gestor alteram
drop policy if exists "professionals: edição por empresa" on public.professionals;
create policy "professionals: edição por gestores" on public.professionals for update to authenticated
  using (company_id = (select private.current_company_id()) and (select private.current_role()) in ('admin','gestor'))
  with check (company_id = (select private.current_company_id()));

create policy "history: leitura por empresa" on public.history_events for select to authenticated
  using (company_id = (select private.current_company_id()));
create policy "history: inclusão por empresa" on public.history_events for insert to authenticated
  with check (company_id = (select private.current_company_id()));
create policy "executions: leitura por empresa" on public.workflow_executions for select to authenticated
  using (company_id = (select private.current_company_id()));

-- =====================================================================
-- STORAGE: bucket privado de anexos, pasta = company_id
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy "anexos: leitura por empresa" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select private.current_company_id())::text);
