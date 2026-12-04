"use client";
import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Paperclip, X } from "lucide-react";
import { Button, cn } from "@/components/ui";
import { PRIORITIES, PRIORITY_LABEL, SERVICE_TYPES } from "@/config/domain";

type Issues = Record<string, string>;
const URG_HINT: Record<string, string> = { baixa: "Pode aguardar alguns dias", media: "Nos próximos dias", alta: "Hoje ou amanhã", critica: "Risco ou operação parada" };

export default function PublicForm() {
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState<Issues>({});
  const [err, setErr] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [urgency, setUrgency] = useState("media");
  const [done, setDone] = useState<{ protocol: string } | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true); setErr(""); setIssues({});
    const fd = new FormData(e.currentTarget);
    fd.set("urgency", urgency);
    fd.delete("attachments");
    files.forEach((f) => fd.append("attachments", f));
    const r = await fetch("/api/public/requests", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) return setDone({ protocol: j.protocol });
    if (j.issues) setIssues(Object.fromEntries(j.issues.map((i: { path: string; message: string }) => [i.path, i.message])));
    setErr(j.error ?? "Não foi possível enviar.");
  };

  if (done)
    return (
      <Wrap>
        <div className="card p-8 text-center animate-slide-up">
          <CheckCircle2 size={40} className="mx-auto text-emerald-600" />
          <h1 className="mt-4 text-2xl font-semibold">Solicitação recebida</h1>
          <p className="mt-2 text-sm text-graphite">Guarde seu número de protocolo. Você receberá atualizações a cada etapa do atendimento.</p>
          <div className="mx-auto mt-6 inline-block rounded-xl bg-carbon px-6 py-4 font-mono text-xl font-semibold tracking-wider text-lime">{done.protocol}</div>
          <div className="mt-8"><Button onClick={() => { setDone(null); setFiles([]); }}>Abrir outra solicitação</Button></div>
        </div>
      </Wrap>
    );

  return (
    <Wrap>
      <div className="mb-8">
        <h1 className="text-3xl font-semibold">Solicitar atendimento</h1>
        <p className="mt-2 text-sm text-graphite">Preencha os dados abaixo. Nossa equipe recebe, analisa e retorna com o agendamento.</p>
      </div>
      <form onSubmit={submit} className="card space-y-6 p-6 md:p-8" noValidate>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <fieldset className="grid gap-4 md:grid-cols-2">
          <legend className="mb-3 text-xs font-semibold uppercase tracking-wider text-graphite">Seus dados</legend>
          <F issues={issues} name="name" label="Nome do solicitante *"><input id="name" name="name" className="input" autoComplete="name" required /></F>
          <F issues={issues} name="company" label="Empresa"><input id="company" name="company" className="input" autoComplete="organization" /></F>
          <F issues={issues} name="phone" label="Telefone / WhatsApp *"><input id="phone" name="phone" className="input" placeholder="(81) 99999-0000" autoComplete="tel" required /></F>
          <F issues={issues} name="email" label="E-mail *"><input id="email" name="email" type="email" className="input" autoComplete="email" required /></F>
        </fieldset>
        <fieldset className="grid gap-4 md:grid-cols-2">
          <legend className="mb-3 text-xs font-semibold uppercase tracking-wider text-graphite">O serviço</legend>
          <F issues={issues} name="service_type" label="Tipo de serviço *">
            <select id="service_type" name="service_type" className="input" defaultValue="" required>
              <option value="" disabled>Selecione…</option>
              {SERVICE_TYPES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </F>
          <F issues={issues} name="address" label="Endereço do atendimento *"><input id="address" name="address" className="input" placeholder="Rua, número, bairro, cidade" autoComplete="street-address" required /></F>
          <F issues={issues} name="description" label="Descrição do problema *" className="md:col-span-2">
            <textarea id="description" name="description" className="input min-h-[120px]" placeholder="O que está acontecendo, desde quando, equipamento envolvido e melhor horário para visita." required />
          </F>
          <div className="md:col-span-2">
            <span className="label">Nível de urgência *</span>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {PRIORITIES.map((p) => (
                <button type="button" key={p} onClick={() => setUrgency(p)} className={cn("rounded-lg border p-3 text-left transition", urgency === p ? "border-carbon bg-carbon text-soft" : "border-line hover:border-graphite/50")}>
                  <div className="text-sm font-medium">{PRIORITY_LABEL[p]}</div>
                  <div className={cn("text-[11px]", urgency === p ? "text-soft/60" : "text-graphite")}>{URG_HINT[p]}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="md:col-span-2">
            <span className="label">Fotografias ou anexos (opcional · até 3 arquivos, 5 MB cada)</span>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line py-5 text-sm text-graphite hover:border-graphite/60">
              <Paperclip size={15} /> Adicionar fotos ou PDF
              <input type="file" name="attachments" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden"
                onChange={(e) => setFiles((f) => [...f, ...Array.from(e.target.files ?? [])].slice(0, 3))} />
            </label>
            {!!files.length && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center gap-1.5 rounded-md bg-soft px-2 py-1 text-xs">{f.name}<button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))}><X size={12} /></button></li>
                ))}
              </ul>
            )}
          </div>
        </fieldset>
        {err && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <p className="max-w-sm text-[11px] text-graphite">Seus dados são usados apenas para este atendimento e não ficam visíveis publicamente.</p>
          <Button variant="primary" className="!h-11 !px-6" loading={busy}>Enviar solicitação</Button>
        </div>
      </form>
    </Wrap>
  );
}

function F({ name, label, children, className, issues }: { name: string; label: string; children: React.ReactNode; className?: string; issues: Issues }) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}</label>
      {children}
      {issues[name] && <p className="mt-1 text-xs text-red-600">{issues[name]}</p>}
    </div>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link href="/" className="font-display text-sm font-semibold">NEXO <span className="font-normal text-graphite">Serviços</span></Link>
          <span className="text-[11px] text-graphite">Atendimento técnico</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">{children}</main>
    </div>
  );
}
