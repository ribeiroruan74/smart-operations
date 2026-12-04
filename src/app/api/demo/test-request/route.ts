import { NextResponse } from "next/server";
import { handler, requireSession, runAfter } from "@/lib/api";
import { SAMPLE_TEST_REQUESTS } from "@/lib/data/seed";
import { createServiceRequest } from "@/lib/services/requests";

/** Cria uma solicitação de teste (dados fictícios) e dispara o fluxo completo. */
export const POST = handler(async () => {
  const s = await requireSession();
  const sample = SAMPLE_TEST_REQUESTS[Math.floor(Math.random() * SAMPLE_TEST_REQUESTS.length)];
  const { order, events } = await createServiceRequest(
    s.companyId,
    { name: sample.name, company: sample.company, email: sample.email, phone: sample.phone, service_type: sample.service_type, description: sample.description, address: sample.address, urgency: sample.urgency },
    [], "demo",
  );
  runAfter(events);
  return NextResponse.json({ order_id: order.id, protocol: order.protocol }, { status: 201 });
});
