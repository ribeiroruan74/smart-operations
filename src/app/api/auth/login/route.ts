import { NextResponse } from "next/server";
import { z } from "zod";
import { timingSafeEqual } from "crypto";
import { env } from "@/lib/env";
import { repo } from "@/lib/data";
import { supabaseSignIn } from "@/lib/data/supabase";
import { SESSION_COOKIE, SESSION_TTL_S, sessionSecret, signSession } from "@/lib/session";
import { clientIp, handler, rateLimit } from "@/lib/api";

const Body = z.object({ email: z.string().email(), password: z.string().min(1).max(200) });
const eq = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const POST = handler(async (req: Request) => {
  if (!rateLimit("login:" + clientIp(req), 8)) return NextResponse.json({ error: "Muitas tentativas. Aguarde 1 minuto." }, { status: 429 });
  const { email, password } = Body.parse(await req.json());

  let user: { uid: string; email: string; name: string; companyId: string; role: "admin" | "gestor" | "tecnico" } | null = null;
  if (env.dataProvider() === "supabase") user = await supabaseSignIn(email, password).catch(() => null);
  if (!user && env.demoLoginEnabled() && eq(email.toLowerCase(), env.demoEmail().toLowerCase()) && eq(password, env.demoPassword())) {
    const company = await repo().getCompanyBySlug(env.defaultCompanySlug());
    if (company) user = { uid: "demo-admin", email, name: "Gestor Demo", companyId: company.id, role: "admin" };
  }
  if (!user) return NextResponse.json({ error: "E-mail ou senha inválidos." }, { status: 401 });

  const token = await signSession(user, sessionSecret());
  const res = NextResponse.json({ ok: true, name: user.name });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && env.appUrl().startsWith("https"),
    path: "/", maxAge: SESSION_TTL_S,
  });
  return res;
});
