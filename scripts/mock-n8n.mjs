#!/usr/bin/env node
/**
 * Simulador local do n8n para TESTES do modo de orquestração externa.
 * Reproduz o comportamento dos workflows exportados em /n8n/workflows:
 *   Webhook (valida x-modus-token) -> HTTP Request para callback_url -> Responde.
 * Também reenvia cada chamada uma segunda vez para provar a idempotência.
 * Uso: MODUS_TOKEN=... node scripts/mock-n8n.mjs  (porta 5678)
 */
import http from "node:http";
const TOKEN = process.env.MODUS_TOKEN ?? "";
const stats = { received: 0, callbacks: 0, duplicates: 0, rejected: 0 };

http.createServer(async (req, res) => {
  if (req.url === "/stats") { res.end(JSON.stringify(stats)); return; }
  let raw = "";
  for await (const c of req) raw += c;
  if (req.headers["x-modus-token"] !== TOKEN) { stats.rejected++; res.writeHead(401).end(); return; }
  stats.received++;
  const body = JSON.parse(raw);
  res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ accepted: true }));

  const call = () => fetch(body.callback_url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-modus-token": TOKEN },
    body: JSON.stringify({ execution_id: body.execution_id, company_id: body.company_id }),
  }).then((r) => r.json());

  setTimeout(async () => {
    try {
      const r1 = await call();
      stats.callbacks++;
      if (!r1.ok && !r1.fatal) {
        await fetch(body.error_callback_url, {
          method: "POST", headers: { "Content-Type": "application/json", "x-modus-token": TOKEN },
          body: JSON.stringify({ type: "workflow_error", execution_id: body.execution_id, company_id: body.company_id, message: r1.error, n8n_execution_id: 999 }),
        });
      }
      const r2 = await call(); // entrega duplicada proposital
      if (r2.duplicate) stats.duplicates++;
    } catch (e) { console.error(e); }
  }, 50);
}).listen(5678, () => console.log("mock n8n em :5678"));
