"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui";

function LoginInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const demo = sp.get("demo") === "1";

  useEffect(() => {
    if (demo) { setEmail("gestor@nexo.demo"); setPassword("demo1234"); }
  }, [demo]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error ?? "Falha no login");
    const next = sp.get("next");
    router.push(next && next.startsWith("/painel") ? next : "/painel");
    router.refresh();
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-carbon p-10 text-soft lg:flex">
        <Link href="/" className="font-display text-base font-semibold">SMART<span className="text-lime">·</span>OPERATIONS</Link>
        <div>
          <p className="max-w-sm font-display text-3xl font-semibold leading-tight">Operações que se coordenam sozinhas. <span className="text-lime">Decisões que continuam humanas.</span></p>
          <p className="mt-4 max-w-sm text-sm text-soft/50">Toda classificação automática passa por revisão do gestor antes de virar ação.</p>
        </div>
        <span className="text-xs text-soft/30">MODUS.FLOW</span>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold">Entrar no painel</h1>
          <p className="mt-1 text-sm text-graphite">Área administrativa da NEXO Serviços.</p>
          <div className="mt-8 space-y-4">
            <div><label className="label" htmlFor="email">E-mail</label><input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            <div><label className="label" htmlFor="pw">Senha</label><input id="pw" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            {err && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
            <Button variant="dark" className="w-full !h-10" loading={busy}>Entrar</Button>
          </div>
          <div className="mt-6 rounded-lg border border-dashed border-line p-3 text-xs text-graphite">
            <b className="text-ink">Modo demonstração:</b> gestor@nexo.demo / demo1234{" "}
            <button type="button" className="ml-1 underline hover:text-ink" onClick={() => { setEmail("gestor@nexo.demo"); setPassword("demo1234"); }}>preencher</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginInner /></Suspense>;
}
