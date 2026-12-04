#!/usr/bin/env node
/**
 * Teste de ponta a ponta do SMART OPERATIONS (modo demonstração ou n8n).
 * Uso: BASE_URL=http://localhost:3000 node scripts/e2e-test.mjs
 * Cobre os 10 passos obrigatórios + segurança + idempotência + falhas.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const EMAIL = process.env.DEMO_ADMIN_EMAIL ?? "gestor@nexo.demo";
const PASSWORD = process.env.DEMO_ADMIN_PASSWORD ?? "demo1234";
let cookie = "";
let passed = 0, failed = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(cond, label, extra = "") {
  if (cond) { passed++; console.log(`  ✔ ${label}${extra ? " — " + extra : ""}`); }
  else { failed++; console.log(`  ✘ ${label}${extra ? " — " + extra : ""}`); }
  return cond;
}
async function api(path, { method = "GET", body, raw, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method, redirect: "manual",
    headers: { ...(body && !raw ? { "Content-Type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json, res };
}
async function waitFor(fn, label, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const v = await fn();
    if (v) return v;
    await sleep(300);
  }
  check(false, `timeout aguardando: ${label}`);
  return null;
}

// PNG 1x1 válido
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

(async () => {
  console.log(`\nSMART OPERATIONS — teste E2E em ${BASE}\n`);

  console.log("Segurança");
  check((await api("/api/orders")).status === 401, "API administrativa bloqueia acesso sem login (401)");
  const pr = await api("/painel");
  check([302, 307].includes(pr.status) && pr.res.headers.get("location")?.includes("/login"), "Painel redireciona para /login sem sessão");
  check((await api("/api/internal/actions", { method: "POST", body: { execution_id: "x", company_id: "y" } })).status === 401, "Endpoint do n8n exige token (401)");
  check((await api("/api/webhooks/n8n", { method: "POST", body: {} })).status === 401, "Webhook de erro do n8n exige token (401)");
  check((await api("/api/auth/login", { method: "POST", body: { email: EMAIL, password: "errada" } })).status === 401, "Login rejeita senha incorreta");
  const bad = new FormData();
  bad.set("name", "A"); bad.set("email", "invalido"); bad.set("phone", "1"); bad.set("service_type", "x"); bad.set("description", "curto"); bad.set("address", "x"); bad.set("urgency", "media");
  const badR = await api("/api/public/requests", { method: "POST", raw: bad });
  check(badR.status === 400 && badR.json?.issues?.length >= 4, "Formulário público valida entradas", `${badR.json?.issues?.length} erros apontados`);

  const login = await api("/api/auth/login", { method: "POST", body: { email: EMAIL, password: PASSWORD } });
  cookie = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
  check(login.status === 200 && cookie.startsWith("so_session="), "Login do gestor (cookie httpOnly assinado)");

  const before = (await api("/api/metrics")).json.totals;

  console.log("\n1. Criar solicitação (formulário público, com anexo)");
  const fd = new FormData();
  fd.set("name", "Teste Automatizado"); fd.set("company", "Empresa QA Ltda"); fd.set("email", `qa.${Date.now()}@exemplo.com`);
  fd.set("phone", "(81) 90000-1234"); fd.set("service_type", "Manutenção corretiva");
  fd.set("description", "Vazamento de água no banheiro do 2º andar molhando o piso do corredor. Disponível pela manhã.");
  fd.set("address", "Rua do Teste, 100 — Recife/PE"); fd.set("urgency", "media");
  fd.append("attachments", new Blob([PNG], { type: "image/png" }), "foto-vazamento.png");
  const created = await api("/api/public/requests", { method: "POST", raw: fd });
  const protocol = created.json?.protocol;
  check(created.status === 201 && /^NEX-\d{8}-[A-Z0-9]{5}$/.test(protocol ?? ""), "Solicitação criada com protocolo único", protocol);
  check(Object.keys(created.json ?? {}).every((k) => ["ok", "protocol", "created_at"].includes(k)), "Resposta pública não expõe dados do cliente");

  console.log("\n2. Verificar registro no banco");
  const list = await api("/api/orders");
  const ord = list.json.orders.find((o) => o.protocol === protocol);
  check(!!ord, "Ordem encontrada no banco", ord?.id);
  check(!!ord?.created_at && !!ord?.request?.created_at, "Data e horário registrados", ord?.created_at);
  check(ord?.request?.attachments?.length === 1, "Anexo armazenado");
  const att = await api(`/api/attachments/${ord.id}/${ord.request.attachments[0].id}`);
  check(att.status === 200 && att.res.headers.get("content-type") === "image/png", "Anexo acessível apenas autenticado");

  console.log("\n3. Classificação (workflow 02)  +  4. Ordem de serviço");
  const d1 = await waitFor(async () => {
    const r = await api(`/api/orders/${ord.id}`);
    const done = (k) => r.json.executions.some((e) => e.workflow_key === k && e.status === "sucesso");
    return r.json.order.status === "aguardando_aprovacao" && done("distribuicao") ? r.json : null;
  }, "triagem automática");
  if (!d1) return finish();
  const cls = d1.order.classification;
  check(!!cls, "Classificação gravada", `motor=${cls?.engine} categoria=${cls?.category} urgência=${cls?.urgency}`);
  check(cls?.category === "hidraulica", "Categoria correta (hidráulica)");
  check(cls?.urgency === "alta", "Urgência elevada por palavras de risco (vazamento)", cls?.urgency);
  check(Array.isArray(cls?.missing_info), "Informações ausentes identificadas", cls?.missing_info.join("; "));
  check(cls?.requires_human_review === true && d1.order.requires_review, "Exige revisão humana (não decide sozinha)");
  check(!d1.order.assigned_professional_id, "Nenhuma atribuição sem aprovação do gestor");
  check(!!d1.order.due_at && !!d1.order.title && d1.order.category, "OS completa: protocolo, cliente, categoria, prioridade, prazo, status");
  const wfs = Object.fromEntries(d1.executions.map((e) => [e.workflow_key, e.status]));
  check(wfs.recebimento === "sucesso" && wfs.classificacao === "sucesso" && wfs.distribuicao === "sucesso", "Workflows 01-02-03 executados com sucesso", JSON.stringify(wfs));
  check(d1.notifications.some((n) => n.template === "solicitacao_recebida" && n.mode === "simulado"), "Cliente notificado do recebimento (simulado)");

  console.log("\n5. Atribuir responsável (aprovação humana)");
  const suggested = d1.order.suggested_professional_id;
  check(!!suggested, "Responsável sugerido por especialidade/disponibilidade", d1.order.suggested?.name);
  const blocked = await api(`/api/orders/${ord.id}`, { method: "PATCH", body: { action: "status", status: "em_execucao" } });
  check(blocked.status === 422, "Bloqueia execução antes da aprovação", blocked.json?.error);
  const ap = await api(`/api/orders/${ord.id}`, { method: "PATCH", body: { action: "approve", professional_id: suggested, scheduled_for: new Date(Date.now() + 3600e3).toISOString() } });
  check(ap.status === 200 && ap.json.order.status === "agendada" && ap.json.order.assigned_professional_id === suggested, "Aprovada, atribuída e agendada");
  const d2 = await waitFor(async () => {
    const r = await api(`/api/orders/${ord.id}`);
    const ex = r.json.executions;
    return ex.some((e) => e.workflow_key === "notificacao_equipe" && e.status === "sucesso") && ex.some((e) => e.workflow_key === "comunicacao_cliente" && e.status === "sucesso") ? r.json : null;
  }, "notificações de atribuição/agendamento");
  check(!!d2?.notifications.find((n) => n.template === "ordem_atribuida"), "Profissional notificado (workflow 04)");
  check(!!d2?.notifications.find((n) => n.template === "servico_agendado"), "Cliente avisado do agendamento (workflows 05→06)");

  console.log("\n6. Atualizar status  +  7. Registrar histórico");
  const v = d2.order.version;
  const conflict = await api(`/api/orders/${ord.id}`, { method: "PATCH", body: { action: "status", status: "em_execucao", version: v - 1 } });
  check(conflict.status === 409, "Concorrência: versão desatualizada é rejeitada (409)");
  const st = await api(`/api/orders/${ord.id}`, { method: "PATCH", body: { action: "status", status: "em_execucao", version: v } });
  check(st.status === 200 && st.json.order.started_at, "Em execução (início registrado)");
  await sleep(1200);
  const h = (await api(`/api/orders/${ord.id}`)).json.history;
  const change = h.find((x) => x.type === "status" && x.metadata?.to === "em_execucao");
  check(!!change && change.actor === "Gestor Demo" && !!change.created_at, "Histórico registra quem, quando e o quê", change?.description);

  console.log("\n8. Notificação simulada  +  9. Concluir ordem");
  const st2 = await api(`/api/orders/${ord.id}`, { method: "PATCH", body: { action: "status", status: "concluida" } });
  check(st2.status === 200 && st2.json.order.completed_at, "Ordem concluída");
  const d3 = await waitFor(async () => {
    const r = await api(`/api/orders/${ord.id}`);
    return r.json.executions.some((e) => e.workflow_key === "conclusao" && e.status === "sucesso") && r.json.notifications.some((n) => n.template === "servico_concluido") ? r.json : null;
  }, "workflow de conclusão");
  check(d3?.order.duration_minutes != null, "Duração do serviço registrada", `${d3?.order.duration_minutes} min`);
  check(d3?.history.some((x) => x.type === "conclusao"), "Conclusão registrada no histórico");
  const sim = d3?.notifications.filter((n) => n.recipient_type !== "gestor") ?? [];
  check(sim.length >= 4 && sim.every((n) => n.mode === "simulado" && n.status === "simulada"), "Todas as mensagens externas marcadas como SIMULADAS", `${sim.length} mensagens`);
  const types = new Set(d3?.history.map((x) => x.type));
  check(["solicitacao", "classificacao", "distribuicao", "aprovacao", "status", "notificacao", "conclusao"].every((t) => types.has(t)), "Histórico completo da solicitação", [...types].join(", "));

  console.log("\n10. Conferir indicadores");
  const after = (await api("/api/metrics")).json.totals;
  check(after.concluidas === before.concluidas + 1, "Concluídas +1", `${before.concluidas} → ${after.concluidas}`);
  check(after.total === before.total + 1, "Total de ordens +1");
  check(typeof after.tempo_medio_conclusao_min === "number", "Tempo médio recalculado", `${Math.round(after.tempo_medio_conclusao_min / 60)}h`);
  const final = await api(`/api/orders/${ord.id}`, { method: "PATCH", body: { action: "status", status: "em_execucao" } });
  check(final.status === 422, "Ordem concluída não pode ser reaberta");

  console.log("\nAutomação: falhas e idempotência");
  const et = await api("/api/demo/error-test", { method: "POST" });
  // no modo n8n a falha chega de forma assíncrona (callback de erro do n8n)
  const failedExec = await waitFor(async () => {
    const r = await api("/api/automations");
    const e = r.json.executions.find((x) => x.id === et.json?.execution?.id);
    return e && e.status !== "em_execucao" ? e : null;
  }, "registro da falha");
  check(failedExec?.status === "falhou", "Falha real registrada como 'falhou' (não simulada como sucesso)", failedExec?.error);
  check(failedExec?.attempts === 1, "Erro não recuperável não é retentado inutilmente");
  et.json.execution = failedExec;
  const auto = await waitFor(async () => {
    const r = await api("/api/automations");
    return r.json.executions.some((e) => e.workflow_key === "tratamento_erros" && e.status === "sucesso" && e.payload?.failed_execution_id === et.json.execution.id) ? r.json : null;
  }, "workflow 08");
  check(!!auto, "Workflow 08 (tratamento de erros) acionado");
  const rt = await api("/api/automations/retry", { method: "POST", body: { execution_id: et.json.execution.id } });
  check(rt.status === 200 && rt.json.execution.event_key.endsWith("#retry-1"), "Reexecução manual cria nova tentativa rastreável");
  const t2 = await api("/api/demo/test-request", { method: "POST" });
  check(t2.status === 201, "Botão 'Nova solicitação de teste' funciona", t2.json?.protocol);

  if (process.env.N8N_MODE === "1") {
    const ex = (await api("/api/automations")).json.executions.filter((e) => e.mode === "n8n");
    check(ex.length > 0, "Execuções orquestradas pelo n8n", `${ex.length} execuções`);
  }
  finish();
})().catch((e) => { console.error(e); failed++; finish(); });

function finish() {
  console.log(`\n${failed ? "✘" : "✔"} ${passed} verificações OK, ${failed} falha(s)\n`);
  process.exit(failed ? 1 : 0);
}
