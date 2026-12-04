"use client";
import { useState } from "react";

/** Barras agrupadas: abertas x concluídas por dia (SVG puro, responsivo). */
export function DailyChart({ data }: { data: { label: string; abertas: number; concluidas: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 200, P = { l: 28, r: 8, t: 12, b: 24 };
  const max = Math.max(2, ...data.flatMap((d) => [d.abertas, d.concluidas]));
  const ticks = [0, Math.ceil(max / 2), max];
  const bw = (W - P.l - P.r) / data.length;
  const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Ordens abertas e concluídas por dia">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#ecece6" />
            <text x={P.l - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill="#777c78">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = P.l + i * bw;
          const w = Math.min(10, bw / 3);
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={x} y={P.t} width={bw} height={H - P.t - P.b} fill={hover === i ? "#f5f5f0" : "transparent"} />
              <rect x={x + bw / 2 - w - 1} y={y(d.abertas)} width={w} height={H - P.b - y(d.abertas)} rx="2" fill="#101110" />
              <rect x={x + bw / 2 + 1} y={y(d.concluidas)} width={w} height={H - P.b - y(d.concluidas)} rx="2" fill="#b5d94e" />
              {(i % 2 === 0 || data.length < 10) && <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="9" fill="#777c78">{d.label}</text>}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-0 rounded-md bg-carbon px-2.5 py-1.5 text-[11px] text-soft shadow" style={{ left: `${((hover + 0.5) / data.length) * 100}%`, transform: "translateX(-50%)" }}>
          <div className="font-medium">{data[hover].label}</div>
          <div>{data[hover].abertas} abertas · {data[hover].concluidas} concluídas</div>
        </div>
      )}
      <div className="mt-2 flex gap-4 text-xs text-graphite">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-carbon" /> Abertas</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[#b5d94e]" /> Concluídas</span>
      </div>
    </div>
  );
}

export function HBars({ data, color = "#101110" }: { data: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.label}>
          <div className="mb-1 flex justify-between text-xs"><span>{d.label}</span><span className="tabular-nums text-graphite">{d.value}</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-black/[.05]">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(d.value / max) * 100}%`, background: color }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Barra empilhada de distribuição por status. */
export function StackBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-black/[.05]">
        {parts.filter((p) => p.value).map((p) => (
          <div key={p.label} title={`${p.label}: ${p.value}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-2 text-xs">
            <i className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
            <span className="text-graphite">{p.label}</span>
            <span className="ml-auto tabular-nums">{p.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Ring({ value, label }: { value: number | null; label: string }) {
  const v = value ?? 0, r = 34, c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-4">
      <svg width="84" height="84" viewBox="0 0 84 84" className="-rotate-90">
        <circle cx="42" cy="42" r={r} stroke="#ecece6" strokeWidth="8" fill="none" />
        <circle cx="42" cy="42" r={r} stroke="#101110" strokeWidth="8" fill="none" strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} strokeLinecap="round" className="transition-all duration-700" />
      </svg>
      <div>
        <div className="font-display text-2xl font-semibold">{value == null ? "—" : `${value}%`}</div>
        <div className="text-xs text-graphite">{label}</div>
      </div>
    </div>
  );
}
