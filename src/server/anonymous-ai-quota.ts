import { createHash } from "node:crypto";

const DAILY_LIMIT = 30;
type Usage = { day: string; count: number };
type AnonymousQuotaGlobal = typeof globalThis & { __repactuaAnonymousAiUsage?: Map<string, Usage> };
const runtime = globalThis as AnonymousQuotaGlobal;
const usage = runtime.__repactuaAnonymousAiUsage ??= new Map<string, Usage>();

function saoPauloDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Hashes the client address before retaining an in-process daily usage key. */
export function anonymousAiClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim();
  const address = forwarded || request.headers.get("x-real-ip")?.trim() || "local-shared";
  return createHash("sha256").update(address).digest("hex");
}

/** A lightweight per-address daily cap for unauthenticated AI access. */
export function consumeAnonymousAiQuota(clientKey: string, now = new Date()): boolean {
  const day = saoPauloDay(now);
  const current = usage.get(clientKey);
  if (!current || current.day !== day) {
    usage.set(clientKey, { day, count: 1 });
    return true;
  }
  if (current.count >= DAILY_LIMIT) return false;
  current.count += 1;
  return true;
}
