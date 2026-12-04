import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { after } from "next/server";
import { timingSafeEqual } from "crypto";
import { ZodError } from "zod";
import { SESSION_COOKIE, sessionSecret, verifySession } from "@/lib/session";
import { emit, type AutomationEvent } from "@/lib/automation/engine";
import { env } from "@/lib/env";
import { safeError } from "@/lib/utils";

export async function getSession() {
  const c = await cookies();
  return verifySession(c.get(SESSION_COOKIE)?.value, sessionSecret());
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireSession() {
  const s = await getSession();
  if (!s) throw new HttpError(401, "Não autenticado");
  return s;
}

/** Envolve um handler: autenticação, erros padronizados e sem vazar detalhes internos. */
export function handler<T extends unknown[]>(fn: (...args: T) => Promise<Response>) {
  return async (...args: T) => {
    try {
      return await fn(...args);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (e instanceof ZodError)
        return NextResponse.json({ error: "Dados inválidos", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
      if (status && status >= 400 && status < 500) return NextResponse.json({ error: (e as Error).message }, { status });
      console.error("[api]", safeError(e));
      return NextResponse.json({ error: "Erro interno. A falha foi registrada." }, { status: 500 });
    }
  };
}

/** Dispara automações depois da resposta (não bloqueia o usuário). */
export function runAfter(events: AutomationEvent[]) {
  if (!events.length) return;
  after(async () => {
    for (const ev of events) {
      try {
        await emit(ev);
      } catch (e) {
        console.error("[automation]", safeError(e));
      }
    }
  });
}

/** Valida o token compartilhado com o n8n (comparação em tempo constante). */
export function verifyN8nToken(req: Request) {
  const expected = env.n8nSecret();
  const got = req.headers.get("x-modus-token") ?? "";
  if (!expected || expected.length < 16) return false;
  const a = Buffer.from(got), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Rate limit simples em memória (por instância) para rotas públicas. */
const hits = new Map<string, number[]>();
export function rateLimit(key: string, max = 5, windowMs = 60_000) {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  return arr.length <= max;
}
export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}
