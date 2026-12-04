import {
  CRITICAL_KEYWORDS, HIGH_KEYWORDS, PRIORITIES, type Priority,
} from "@/config/domain";
import type { Category, Classification, Professional } from "@/lib/types";
import { suggestProfessional } from "@/lib/assignment";

export interface ClassifyInput {
  description: string;
  service_type: string;
  urgency: Priority;
  address: string;
  phone: string;
  email: string;
  attachments_count: number;
}

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const rank = (p: Priority) => PRIORITIES.indexOf(p);
const maxP = (a: Priority, b: Priority) => (rank(a) >= rank(b) ? a : b);

/** Classificação determinística por regras — usada sem credenciais de IA ou como fallback. */
export function classifyByRules(
  input: ClassifyInput,
  categories: Category[],
  team: Professional[],
  openCount: Record<string, number>,
): Classification {
  const text = norm(`${input.service_type} ${input.description}`);

  // 1) Categoria por pontuação de palavras-chave
  let best = { slug: "manutencao_predial", score: 0 };
  for (const c of categories) {
    const score = c.keywords.reduce((acc, k) => acc + (text.includes(norm(k)) ? 1 : 0), 0);
    if (score > best.score) best = { slug: c.slug, score };
  }
  if (best.score === 0) {
    const st = norm(input.service_type);
    if (st.includes("limpeza")) best = { slug: "limpeza", score: 0.5 };
    else if (st.includes("instala")) best = { slug: "instalacao", score: 0.5 };
    else if (st.includes("suporte")) best = { slug: "ti_redes", score: 0.5 };
  }

  // 2) Urgência: a informada pelo cliente, elevada por sinais de risco
  let urgency: Priority = input.urgency;
  const critical = CRITICAL_KEYWORDS.some((k) => text.includes(norm(k)));
  const high = HIGH_KEYWORDS.some((k) => text.includes(norm(k)));
  if (critical) urgency = maxP(urgency, "critica");
  else if (high) urgency = maxP(urgency, "alta");

  // 3) Informações ausentes
  const missing: string[] = [];
  if (input.description.trim().length < 40) missing.push("Descrição detalhada do problema");
  if (!/\d/.test(input.address)) missing.push("Número do endereço");
  if (input.attachments_count === 0 && ["hidraulica", "eletrica", "manutencao_predial", "climatizacao"].includes(best.slug))
    missing.push("Fotos do local ou equipamento");
  if (best.slug === "climatizacao" && !/(btu|marca|modelo|split|janela)/.test(text))
    missing.push("Modelo/capacidade do equipamento");
  if (!/(horario|horário|manha|manhã|tarde|noite|disponivel|disponível)/.test(text))
    missing.push("Melhor horário para visita");

  // 4) Tipo de atendimento
  let attendance = "Visita técnica agendada";
  if (urgency === "critica" || urgency === "alta") attendance = "Visita técnica emergencial";
  if (best.slug === "ti_redes" && urgency !== "critica") attendance = "Atendimento remoto";
  if (best.slug === "instalacao") attendance = "Orçamento prévio + visita";

  // 5) Resumo
  const firstSentence = input.description.split(/(?<=[.!?])\s/)[0].trim();
  const cat = categories.find((c) => c.slug === best.slug);
  const summary = `${cat?.name ?? "Serviço"}: ${firstSentence.length > 140 ? firstSentence.slice(0, 137) + "…" : firstSentence}`;

  // 6) Responsável sugerido
  const sugg = suggestProfessional(best.slug, team, openCount);

  const confidence = Math.min(0.95, 0.45 + best.score * 0.15);
  return {
    engine: "regras",
    category: best.slug,
    summary,
    urgency,
    attendance_type: attendance,
    missing_info: missing,
    suggested_professional_id: sugg.professional?.id ?? null,
    suggestion_reason: sugg.reason,
    confidence: Number(confidence.toFixed(2)),
    requires_human_review: true,
    model: null,
    analyzed_at: new Date().toISOString(),
  };
}
