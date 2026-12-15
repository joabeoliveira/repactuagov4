import { createHmac } from "node:crypto";
export { ANONYMOUS_AI_DAILY_LIMIT, DEFAULT_AI_DAILY_LIMIT } from "./ai-constants";

/** Hashes a client address. Production must configure the trusted proxy's overwritten IP header. */
export function anonymousAiClientKey(request: Request): string {
  const configuredHeader = process.env.TRUSTED_PROXY_IP_HEADER?.trim().toLowerCase();
  const header = configuredHeader === "x-real-ip" || configuredHeader === "x-forwarded-for"
    ? configuredHeader
    : process.env.NODE_ENV === "production" ? null : "x-forwarded-for";
  const forwarded = header === "x-forwarded-for" ? request.headers.get(header)?.split(",", 1)[0]?.trim() : undefined;
  const direct = header === "x-real-ip" ? request.headers.get(header)?.trim() : undefined;
  // Fail closed to one shared bucket rather than trusting spoofable headers when production proxy config is absent.
  const address = forwarded || direct || (process.env.NODE_ENV === "production" ? "proxy-ip-header-not-configured" : "local-shared");
  const secret = process.env.BETTER_AUTH_SECRET ?? "repactuagov-local-development-only";
  return createHmac("sha256", secret).update(address).digest("hex");
}
