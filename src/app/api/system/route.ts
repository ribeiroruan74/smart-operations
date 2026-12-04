import { NextResponse } from "next/server";
import { integrationStatus, env } from "@/lib/env";
import { repo } from "@/lib/data";
import { handler, requireSession } from "@/lib/api";

export const dynamic = "force-dynamic";
export const GET = handler(async () => {
  const s = await requireSession();
  const company = await repo().getCompany(s.companyId);
  return NextResponse.json({
    user: { name: s.name, email: s.email, role: s.role },
    company: company ? { name: company.name, slug: company.slug } : null,
    integrations: integrationStatus(),
    details: {
      openai_model: env.openaiKey() ? env.openaiModel() : null,
      n8n_base_url: env.n8nBaseUrl() ? env.n8nBaseUrl().replace(/\/\/([^/]+)/, "//$1") : null,
      whatsapp_template: env.whatsappEnabled() ? env.whatsappTemplate() || "(texto livre)" : null,
    },
  });
});
