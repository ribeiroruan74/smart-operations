import "server-only";
import { z } from "zod";
import { PRIORITIES, ATTENDANCE_TYPES } from "@/config/domain";
import { env } from "@/lib/env";
import type { Category, Classification, Professional } from "@/lib/types";
import { classifyByRules, type ClassifyInput } from "./rules";
import { safeError } from "@/lib/utils";

const AiSchema = z.object({
  category: z.string(),
  summary: z.string().min(5).max(400),
  urgency: z.enum(PRIORITIES),
  attendance_type: z.string(),
  missing_info: z.array(z.string()).max(8),
  suggested_professional_id: z.string().nullable(),
  suggestion_reason: z.string().max(300),
  confidence: z.number().min(0).max(1),
});

/**
 * Classifica a solicitação. Usa OpenAI quando OPENAI_API_KEY estiver configurada;
 * caso contrário (ou em erro), usa regras. Sempre exige revisão humana.
 */
export async function classifyRequest(
  input: ClassifyInput,
  categories: Category[],
  team: Professional[],
  openCount: Record<string, number>,
): Promise<Classification> {
  const rules = classifyByRules(input, categories, team, openCount);
  const key = env.openaiKey();
  if (!key) return rules;

  try {
    const teamInfo = team
      .filter((p) => p.status === "ativo")
      .map((p) => ({
        id: p.id, nome: p.name, especialidades: p.specialties, disponibilidade: p.availability,
        ordens_abertas: openCount[p.id] ?? 0, limite: p.max_concurrent,
      }));

    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 20000);
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.openaiModel(),
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Você é o analista de triagem de uma empresa de serviços técnicos. Analise a solicitação e responda SOMENTE um JSON com as chaves: " +
              "category (um dos slugs: " + categories.map((c) => c.slug).join(", ") + "), " +
              "summary (resumo objetivo em 1-2 frases, português), urgency (baixa|media|alta|critica — eleve se houver risco a pessoas ou operação parada), " +
              "attendance_type (um de: " + ATTENDANCE_TYPES.join(" | ") + "), missing_info (lista de informações que faltam para o atendimento), " +
              "suggested_professional_id (id de um profissional da equipe com a especialidade, disponível e com menor carga; null se nenhum), " +
              "suggestion_reason (motivo curto), confidence (0 a 1). Não invente dados do cliente.",
          },
          {
            role: "user",
            content: JSON.stringify({
              tipo_servico: input.service_type,
              descricao: input.description,
              urgencia_informada: input.urgency,
              endereco_informado: input.address ? "sim" : "não",
              endereco_tem_numero: /\d/.test(input.address),
              anexos: input.attachments_count,
              equipe: teamInfo,
            }),
          },
        ],
      }),
    });
    clearTimeout(t);
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
    const data = await res.json();
    const parsed = AiSchema.parse(JSON.parse(data.choices?.[0]?.message?.content ?? "{}"));

    // Validações de segurança: a IA não pode inventar categoria ou profissional.
    const category = categories.some((c) => c.slug === parsed.category) ? parsed.category : rules.category;
    const prof = team.find((p) => p.id === parsed.suggested_professional_id);
    const profOk = prof && prof.status === "ativo" && prof.availability !== "ausente" && prof.specialties.includes(category);

    return {
      engine: "openai",
      category,
      summary: parsed.summary,
      urgency: parsed.urgency,
      attendance_type: parsed.attendance_type,
      missing_info: parsed.missing_info,
      suggested_professional_id: profOk ? prof!.id : rules.suggested_professional_id,
      suggestion_reason: profOk ? parsed.suggestion_reason : `${rules.suggestion_reason} (sugestão da IA descartada por não atender às regras)`,
      confidence: parsed.confidence,
      requires_human_review: true,
      model: env.openaiModel(),
      analyzed_at: new Date().toISOString(),
    };
  } catch (e) {
    return { ...rules, fallback_reason: `IA indisponível, usadas regras: ${safeError(e)}` };
  }
}
