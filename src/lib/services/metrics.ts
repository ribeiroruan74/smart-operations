import "server-only";
import { PENDING_STATUSES, STATUSES } from "@/config/domain";
import { repo } from "@/lib/data";
import { openCountByProfessional } from "@/lib/assignment";
import type { ProfessionalWithStats } from "@/lib/types";

export async function computeMetrics(companyId: string) {
  const [orders, categories] = await Promise.all([repo().listOrders(companyId), repo().listCategories(companyId)]);
  const now = Date.now();
  const d30 = now - 30 * 86400_000;
  const done = orders.filter((o) => o.status === "concluida");
  const withDuration = done.filter((o) => o.duration_minutes != null);
  const avgMinutes = withDuration.length ? withDuration.reduce((a, o) => a + (o.duration_minutes ?? 0), 0) / withDuration.length : null;
  const execs = done.filter((o) => o.execution_minutes != null);
  const avgExec = execs.length ? execs.reduce((a, o) => a + (o.execution_minutes ?? 0), 0) / execs.length : null;
  const onTime = done.filter((o) => o.due_at && o.completed_at && o.completed_at <= o.due_at).length;
  const open = orders.filter((o) => o.status !== "concluida" && o.status !== "cancelada");
  const overdue = open.filter((o) => o.due_at && new Date(o.due_at).getTime() < now).length;

  // Série diária (14 dias): abertas x concluídas
  const days: { date: string; label: string; abertas: number; concluidas: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * 86400_000);
    const key = d.toLocaleDateString("en-CA", { timeZone: "America/Recife" });
    days.push({ date: key, label: d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Recife" }), abertas: 0, concluidas: 0 });
  }
  const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Recife" });
  for (const o of orders) {
    const a = days.find((d) => d.date === dayKey(o.created_at));
    if (a) a.abertas++;
    if (o.completed_at) {
      const c = days.find((d) => d.date === dayKey(o.completed_at!));
      if (c) c.concluidas++;
    }
  }

  return {
    totals: {
      recebidas_30d: orders.filter((o) => new Date(o.created_at).getTime() >= d30).length,
      total: orders.length,
      em_execucao: orders.filter((o) => o.status === "em_execucao").length,
      pendentes: orders.filter((o) => PENDING_STATUSES.includes(o.status)).length,
      aguardando_aprovacao: orders.filter((o) => o.status === "aguardando_aprovacao").length,
      concluidas: done.length,
      canceladas: orders.filter((o) => o.status === "cancelada").length,
      urgentes: open.filter((o) => o.priority === "alta" || o.priority === "critica").length,
      atrasadas: overdue,
      tempo_medio_conclusao_min: avgMinutes,
      tempo_medio_execucao_min: avgExec,
      sla_cumprido_pct: done.length ? Math.round((onTime / done.length) * 100) : null,
    },
    por_status: STATUSES.map((s) => ({ status: s, total: orders.filter((o) => o.status === s).length })),
    por_categoria: categories
      .map((c) => ({ slug: c.slug, name: c.name, total: orders.filter((o) => o.category === c.slug).length }))
      .sort((a, b) => b.total - a.total),
    serie_diaria: days,
  };
}

export async function teamWithStats(companyId: string): Promise<ProfessionalWithStats[]> {
  const [team, orders] = await Promise.all([repo().listProfessionals(companyId), repo().listOrders(companyId)]);
  const open = openCountByProfessional(orders);
  return team.map((p) => {
    const mine = orders.filter((o) => o.assigned_professional_id === p.id && o.status === "concluida");
    const ex = mine.filter((o) => o.execution_minutes != null);
    const ontime = mine.filter((o) => o.due_at && o.completed_at && o.completed_at <= o.due_at).length;
    return {
      ...p,
      open_orders: open[p.id] ?? 0,
      completed_orders: mine.length,
      avg_execution_minutes: ex.length ? Math.round(ex.reduce((a, o) => a + (o.execution_minutes ?? 0), 0) / ex.length) : null,
      on_time_rate: mine.length ? Math.round((ontime / mine.length) * 100) : null,
    };
  });
}
