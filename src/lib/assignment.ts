import type { Professional } from "@/lib/types";
import { DEFAULT_CATEGORIES } from "@/config/domain";

const catLabel = (slug: string) => DEFAULT_CATEGORIES.find((c) => c.slug === slug)?.name.toLowerCase() ?? slug.replace(/_/g, " ");

/**
 * Sugere o profissional com base em especialidade, disponibilidade e carga atual.
 * Regra: especialistas ativos e não ausentes, com vaga (open < max_concurrent),
 * ordenados por carga (menor primeiro), preferindo "disponível" a "em campo".
 * Sem especialista livre -> generalista de manutenção predial -> ninguém (gestor decide).
 */
export function suggestProfessional(
  categorySlug: string,
  team: Professional[],
  openCount: Record<string, number>,
): { professional: Professional | null; reason: string } {
  const eligible = (p: Professional) =>
    p.status === "ativo" && p.availability !== "ausente" && (openCount[p.id] ?? 0) < p.max_concurrent;

  const score = (p: Professional) =>
    (openCount[p.id] ?? 0) * 10 + (p.availability === "em_campo" ? 5 : 0) + (p.specialties[0] === categorySlug ? 0 : 1);

  const pick = (list: Professional[]) =>
    [...list].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))[0] ?? null;

  const specialists = team.filter((p) => p.specialties.includes(categorySlug));
  const free = specialists.filter(eligible);
  const chosen = pick(free);
  if (chosen) {
    return {
      professional: chosen,
      reason: `Especialista em ${catLabel(categorySlug)}, ${chosen.availability === "disponivel" ? "disponível" : "em campo"}, ${openCount[chosen.id] ?? 0} ordem(ns) aberta(s).`,
    };
  }
  if (categorySlug !== "manutencao_predial") {
    const generalist = pick(team.filter((p) => p.specialties.includes("manutencao_predial") && eligible(p)));
    if (generalist)
      return {
        professional: generalist,
        reason: `Nenhum especialista livre; sugerido generalista de manutenção predial (${openCount[generalist.id] ?? 0} aberta(s)).`,
      };
  }
  return {
    professional: null,
    reason: specialists.length
      ? "Especialistas indisponíveis ou no limite de carga — atribuição manual necessária."
      : "Nenhum profissional com essa especialidade — atribuição manual necessária.",
  };
}

export function openCountByProfessional(orders: { assigned_professional_id: string | null; status: string }[]) {
  const map: Record<string, number> = {};
  for (const o of orders) {
    if (!o.assigned_professional_id) continue;
    if (o.status === "concluida" || o.status === "cancelada") continue;
    map[o.assigned_professional_id] = (map[o.assigned_professional_id] ?? 0) + 1;
  }
  return map;
}
