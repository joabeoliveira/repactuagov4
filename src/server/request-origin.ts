/** Returns true only when a valid Origin header matches the configured app origin. */
export function isTrustedOrigin(originHeader: string | null, configuredUrl: string | undefined): boolean {
  if (!originHeader || !configuredUrl) return false;
  try {
    const origin = new URL(originHeader);
    const configured = new URL(configuredUrl);
    if (origin.origin !== originHeader) return false;
    if (origin.origin === configured.origin) return true;
    const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
    return process.env.NODE_ENV === "development" &&
      origin.protocol === "http:" && configured.protocol === "http:" &&
      origin.port === configured.port && loopback.has(origin.hostname) && loopback.has(configured.hostname);
  } catch {
    return false;
  }
}
