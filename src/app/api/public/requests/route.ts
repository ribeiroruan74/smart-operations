import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { repo } from "@/lib/data";
import { clientIp, handler, rateLimit, runAfter } from "@/lib/api";
import { createServiceRequest, RequestSchema, validateFiles } from "@/lib/services/requests";

/** Formulário público. Retorna APENAS o protocolo — nenhum dado de cliente é exposto. */
export const POST = handler(async (req: Request) => {
  if (!rateLimit("form:" + clientIp(req), 5)) return NextResponse.json({ error: "Muitas solicitações. Tente novamente em 1 minuto." }, { status: 429 });
  const form = await req.formData();
  if (String(form.get("website") ?? "")) return NextResponse.json({ ok: true, protocol: "—" }); // honeypot anti-bot

  const input = RequestSchema.parse(Object.fromEntries(["name", "phone", "email", "company", "service_type", "description", "address", "urgency"].map((k) => [k, String(form.get(k) ?? "")])));
  const files = form.getAll("attachments").filter((f): f is File => f instanceof File && f.size > 0);
  const fileError = validateFiles(files);
  if (fileError) return NextResponse.json({ error: fileError }, { status: 400 });

  const company = await repo().getCompanyBySlug(env.defaultCompanySlug());
  if (!company) return NextResponse.json({ error: "Empresa não configurada" }, { status: 500 });

  const { order, events } = await createServiceRequest(company.id, input, files, "formulario");
  runAfter(events);
  return NextResponse.json({ ok: true, protocol: order.protocol, created_at: order.created_at }, { status: 201 });
});
