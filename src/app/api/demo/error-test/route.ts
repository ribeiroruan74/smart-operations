import { NextResponse } from "next/server";
import { handler, requireSession } from "@/lib/api";
import { emit } from "@/lib/automation/engine";

/**
 * Teste do tratamento de erros: dispara o workflow de notificação da equipe
 * para uma ordem inexistente. A falha é REAL (não simulada) e deve aparecer
 * como "falhou" + acionar o workflow 08.
 */
export const POST = handler(async () => {
  const s = await requireSession();
  const fakeId = `ordem-inexistente-${Date.now()}`;
  const exec = await emit({ type: "order.assigned", companyId: s.companyId, orderId: fakeId, key: `order.assigned:${fakeId}`, payload: { professional_id: "x" } });
  return NextResponse.json({ execution: exec });
});
