# SMART OPERATIONS — MODUS.FLOW

Sistema de automação operacional de ponta a ponta para empresas de serviços técnicos.
Empresa demonstrativa: **NEXO SERVIÇOS** (fictícia).

> Foco: o que acontece **depois** que uma solicitação de serviço chega — triagem, distribuição, ordem de serviço, execução, comunicação e indicadores. Não é um CRM de captação.

---

## Visão geral

```
Formulário público ──► Registro + protocolo ──► [01 Recebimento] ──► [02 Classificação IA/regras]
                                                                          │
                                                       [03 Distribuição: sugere responsável]
                                                                          │
                                         ★ Revisão humana obrigatória (gestor aprova) ★
                                                                          │
           [04 Notificação da equipe] ◄── atribuição      mudança de status ──► [05 Atualização de status]
                                                                          │
                                                   [06 Comunicação ao cliente] / [07 Conclusão]
                                     qualquer falha após retentativas ──► [08 Tratamento de erros]
```

| Camada | Onde fica |
|---|---|
| Frontend (Next.js App Router, Tailwind v4) | `src/app`, `src/components` |
| Backend (rotas de API, serviços de negócio) | `src/app/api`, `src/lib/services` |
| Banco de dados (adaptadores local / Supabase) | `src/lib/data`, `supabase/` |
| Workflows (motor interno + n8n) | `src/lib/automation`, `n8n/workflows` |
| Integrações (OpenAI, WhatsApp) | `src/lib/ai`, `src/lib/notifications.ts` |
| Configuração de domínio (status, SLA, categorias) | `src/config/domain.ts` |

### Telas
- **/** — página institucional da demonstração
- **/solicitar** — formulário público (retorna apenas o protocolo; nenhum dado de cliente é exibido publicamente)
- **/login** — acesso administrativo
- **/painel** — Visão geral (KPIs, gráficos, SLA, triagens pendentes, automações recentes)
- **/painel/ordens** — tabela com busca, filtros, ordenação, edição de status e atribuição; detalhe com acompanhamento ao vivo
- **/painel/quadro** — Kanban por status (arrastar e soltar dispara a automação)
- **/painel/equipe** — profissionais, disponibilidade, carga, desempenho e distribuição de tarefas
- **/painel/automacoes** — 8 workflows, últimas execuções, erros, reexecução manual, teste de falha
- **/painel/historico** — auditoria completa por tipo de evento
- **/painel/integracoes** — o que é real e o que é simulado

### Real × simulado (sempre identificado na interface)
| Selo | Significado |
|---|---|
| `REAL` | ação externa executada de fato (ex.: mensagem enviada pela WhatsApp Cloud API) |
| `N8N` | etapa orquestrada pelo seu n8n |
| `MOTOR INTERNO` | etapa executada pelo motor do próprio app (lógica real, sem n8n externo) |
| `SIMULADO` | nada saiu do sistema (mensagens de demonstração) |
| `IA · OPENAI` / `REGRAS` | motor que classificou a solicitação |

Falhas nunca são mascaradas: uma execução que falhou aparece como **Falhou**, com erro, número de tentativas e o workflow 08 acionado.

---

## 1. Instalação

Requisitos: Node.js 20+ (testado em 22).

```bash
npm install
cp .env.example .env.local
# gere um segredo de sessão:
openssl rand -hex 32   # cole em AUTH_SECRET
```

## 2. Execução local (modo demonstração — zero contas externas)

```bash
npm run dev            # http://localhost:3000
```

- Painel: **/login** → `gestor@nexo.demo` / `demo1234` (configurável em `DEMO_ADMIN_*`)
- Dados fictícios já carregados (22 ordens, 8 profissionais, 10 clientes).
- Botão **“Nova solicitação de teste”** (topo do painel) cria uma solicitação e abre o acompanhamento ao vivo de cada workflow.
- **Integrações → Restaurar dados demo** volta ao estado inicial. Os dados ficam em `.data/db.json`.

## 3. Variáveis de ambiente

Todas em `.env.example`, comentadas. Resumo:

| Variável | Obrigatória | Uso |
|---|---|---|
| `APP_URL` | sim | URL pública do app (callbacks do n8n) |
| `AUTH_SECRET` | sim (≥32 chars) | assinatura do cookie de sessão |
| `DATA_PROVIDER` | — | `local` (demo) ou `supabase` |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | com Supabase | banco, auth e storage |
| `N8N_WEBHOOK_BASE_URL`, `N8N_WEBHOOK_SECRET` | com n8n | orquestração externa |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | opcional | classificação por IA |
| `WHATSAPP_ENABLED`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME` | opcional | envio real |

Nenhuma variável usa prefixo `NEXT_PUBLIC_`: **nenhuma chave chega ao navegador**.

## 4. Banco de dados (Supabase)

1. Crie um projeto no Supabase.
2. SQL Editor → rode `supabase/migrations/20261204000000_smart_operations.sql` e depois `supabase/seed.sql`
   (ou `supabase db push` com a CLI).
3. Authentication → Users → crie o usuário gestor. Vincule-o à empresa (comando ao final do `seed.sql`).
4. No `.env.local`: `DATA_PROVIDER=supabase` + URL e chaves (Settings → API).
5. (Opcional, vitrine) Carregar os dados fictícios da NEXO: rode o app uma vez em modo local para gerar `.data/db.json` e depois
   `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/load-demo-supabase.mjs`. Com `DEMO_LOGIN_ENABLED=true`, o login `gestor@nexo.demo` continua funcionando no modo Supabase.

O que a migração cria:
- Tabelas: `companies`, `profiles`, `categories`, `professionals`, `clients`, `service_requests`, `service_orders`, `notifications`, `history_events`, `workflow_executions`.
- **RLS em todas as tabelas**, isolando por empresa via `private.current_company_id()` (security definer em schema não exposto, `(select auth.uid())` conforme a documentação atual do Supabase), GRANTs explícitos por papel e **nenhum acesso para `anon`**.
- Validações (checks de e-mail, tamanho, status, responsável obrigatório para execução), índices nas colunas das políticas, `updated_at` automático, histórico **somente-inserção**, `unique(company_id, event_key)` para idempotência e bucket privado `attachments` com política por pasta da empresa.

A migração foi validada em Postgres (PGlite) com testes de isolamento entre empresas: `scripts/validate-sql.mjs`.

## 5. Workflows n8n

Arquivos em `n8n/workflows/` (importáveis em *Workflows → Import from file*):

| # | Workflow | Webhook | Evento |
|---|---|---|---|
| 01 | Recebimento de solicitação | `so-recebimento` | `request.created` |
| 02 | Classificação inteligente | `so-classificacao` | `order.classify` |
| 03 | Distribuição de tarefas | `so-distribuicao` | `order.distribute` |
| 04 | Notificação da equipe | `so-notificacao-equipe` | `order.assigned` |
| 05 | Atualização de status | `so-atualizacao-status` | `order.status_changed` |
| 06 | Comunicação ao cliente | `so-comunicacao-cliente` | `client.notify` |
| 07 | Conclusão da ordem | `so-conclusao` | `order.completed` |
| 08 | Tratamento de erros | Error Trigger | falhas do n8n |

**Como importar e ativar**
1. No n8n, crie a credencial **Header Auth** chamada `MODUS Token`: Name `x-modus-token`, Value = mesmo valor de `N8N_WEBHOOK_SECRET`.
2. Defina as variáveis de ambiente do n8n: `MODUS_APP_URL` (URL do app) e `MODUS_COMPANY_ID` (UUID da empresa).
3. Importe os 8 arquivos, selecione a credencial nos nós e, em *Settings* dos workflows 01–07, defina **Error Workflow = SMART OPS · 08**.
4. Ative os workflows e configure no app: `N8N_WEBHOOK_BASE_URL=https://seu-n8n/webhook` (sem barra no final).

**Contrato app ⇄ n8n**
- App → n8n: `POST {base}/{webhook}` com `x-modus-token`, `x-modus-timestamp`, `x-modus-signature` (HMAC-SHA256 de `timestamp.body`) e `x-idempotency-key`. Corpo: `execution_id`, `event_type`, `company_id`, `order_id`, `payload` (somente IDs técnicos — sem dados pessoais).
- n8n → app: `POST /api/internal/actions` `{execution_id, company_id}`. A etapa de negócio roda no app (uma única fonte de regras e credenciais). Idempotente: uma segunda entrega devolve `duplicate: true` sem reprocessar.
- Erro recuperável → HTTP 500 → o nó do n8n retenta (3×, 2 s). Erro não recuperável → `200 {ok:false, fatal:true}` (já registrado; o n8n não retenta).
- Falha definitiva → ramo de erro → `POST /api/webhooks/n8n` → execução marcada **Falhou** e workflow 08 acionado.

**Mecanismos**: retentativas controladas (motor interno: 3 tentativas com backoff; n8n: `retryOnFail`), prevenção de duplicidade (`event_key` único + registro “Duplicado ignorado”), logs de execução com duração e tentativas, reexecução manual rastreável (`#retry-N`), logs sem dados sensíveis (telefones mascarados, tokens removidos de mensagens de erro).

## 6. Ativação das integrações reais

| Integração | Como ativar | Sem credencial |
|---|---|---|
| Supabase | `DATA_PROVIDER=supabase` + chaves | arquivo local `.data/` |
| n8n | `N8N_WEBHOOK_BASE_URL` + `N8N_WEBHOOK_SECRET` | motor interno executa os mesmos 8 workflows |
| OpenAI | `OPENAI_API_KEY` | regras determinísticas; em erro da IA, fallback automático com o motivo registrado |
| WhatsApp Cloud API | `WHATSAPP_ENABLED=true` + `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` | notificações simuladas no painel |

WhatsApp: mensagens iniciadas pela empresa fora da janela de 24 h exigem template aprovado na Meta — defina `WHATSAPP_TEMPLATE_NAME` (um template com 1 variável de corpo). **Nenhuma mensagem real é enviada sem `WHATSAPP_ENABLED=true`.**

A IA nunca decide sozinha: categoria e responsável são validados contra as regras (a IA não pode inventar categoria nem profissional) e toda triagem fica **Aguardando aprovação** até o gestor confirmar.

## 7. Testes

```bash
npm run build && npm start         # em outro terminal:
npm run test:e2e                   # 44 verificações
```
Cobre os 10 passos obrigatórios (criar solicitação → banco → classificação → OS → atribuição → status → histórico → notificação simulada → conclusão → indicadores), mais segurança (401 sem sessão, token do n8n, validação, dados não expostos), concorrência (409), falha real + workflow 08, reexecução e botão de teste.

Teste do modo n8n sem um n8n de verdade (simulador que reproduz os workflows exportados, inclusive entrega duplicada):
```bash
MODUS_TOKEN=segredo node scripts/mock-n8n.mjs &
DATA_DIR=.data-n8n N8N_WEBHOOK_BASE_URL=http://localhost:5678/webhook N8N_WEBHOOK_SECRET=segredo APP_URL=http://localhost:3001 npx next start -p 3001 &
BASE_URL=http://localhost:3001 N8N_MODE=1 npm run test:e2e   # 45 verificações
```

## 8. Deploy (Vercel recomendado)

> Não faça deploy em produção nem ative envios reais sem autorização do cliente.

1. Suba o repositório no GitHub e importe na Vercel (framework Next.js detectado automaticamente).
2. Configure as variáveis de ambiente (Production/Preview). Para uma demonstração pública persistente, use `DATA_PROVIDER=supabase`.
   - Em `DATA_PROVIDER=local` na Vercel, os dados ficam em `/tmp` (efêmero, por instância): serve apenas para uma vitrine descartável.
3. `APP_URL` = domínio final (https) — o cookie de sessão passa a ser `Secure`.
4. Aponte o n8n (`MODUS_APP_URL`) para o mesmo domínio.

Alternativas: qualquer host Node (`npm run build && npm start`) ou Docker com `node:22-alpine`.

## 9. Segurança implementada
- Sessão assinada (HMAC-SHA256) em cookie `httpOnly`/`SameSite=Lax`, validada no middleware para `/painel` e `/api/*`.
- Rotas internas do n8n protegidas por token compartilhado com comparação em tempo constante.
- Validação de entradas com Zod (API) e constraints (banco); upload limitado a 3 arquivos, 5 MB, tipos permitidos; anexos servidos só a usuários autenticados da mesma empresa.
- Rate limit no formulário público e no login; honeypot anti-bot.
- Todas as consultas filtradas por `company_id` da sessão + RLS no Supabase.
- Concorrência otimista (`version`) contra edições simultâneas.
- Cabeçalhos de segurança (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`).

## 10. Adaptar para outro cliente
1. `src/config/domain.ts`: categorias, palavras-chave, SLA, tipos de serviço, status.
2. `supabase/seed.sql`: empresa, categorias e equipe reais.
3. `src/lib/notifications.ts`: textos das mensagens.
4. Cores e fontes: `src/app/globals.css` (`@theme`).
5. Novos clientes no mesmo banco: nova linha em `companies` + perfis — o isolamento por RLS já está pronto.

---
© MODUS.FLOW
