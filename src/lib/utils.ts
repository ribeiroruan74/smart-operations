import { randomUUID, randomInt } from "crypto";

export const uid = () => randomUUID();
export const nowIso = () => new Date().toISOString();

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Protocolo legível e único: NEX-20261204-7K4Q2 */
export function generateProtocol(prefix = "NEX", date = new Date()) {
  const d = date.toISOString().slice(0, 10).replace(/-/g, "");
  let r = "";
  for (let i = 0; i < 5; i++) r += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}-${d}-${r}`;
}

export function maskPhone(p?: string | null) {
  if (!p) return null;
  const digits = p.replace(/\D/g, "");
  if (digits.length < 6) return "***";
  return `${digits.slice(0, 4)}****${digits.slice(-3)}`;
}
export function maskEmail(e?: string | null) {
  if (!e) return null;
  const [u, d] = e.split("@");
  if (!d) return "***";
  return `${u.slice(0, 2)}***@${d}`;
}

export function normalizePhone(p: string) {
  let digits = p.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = "55" + digits;
  return digits;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function minutesBetween(a: string, b: string) {
  return Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
}

/** Remove campos sensíveis antes de registrar em logs. */
export function safeError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg
    .replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer ***")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-***")
    .replace(/\b\d{10,13}\b/g, "***")
    .slice(0, 500);
}
