import "server-only";
import { repo } from "@/lib/data";
import type { HistoryEvent, ServiceOrder } from "@/lib/types";
import { nowIso, uid } from "@/lib/utils";

export async function logHistory(
  companyId: string,
  order: Pick<ServiceOrder, "id" | "protocol"> | null,
  type: HistoryEvent["type"],
  description: string,
  actor = "Sistema",
  metadata: Record<string, unknown> = {},
) {
  await repo().addHistory({
    id: uid(), company_id: companyId, order_id: order?.id ?? null, protocol: order?.protocol ?? null,
    type, description, actor, metadata, created_at: nowIso(),
  });
}
