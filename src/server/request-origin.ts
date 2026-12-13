/** Returns true only when a valid Origin header matches the configured app origin. */
export function isTrustedOrigin(originHeader: string | null, configuredUrl: string | undefined): boolean {
  if (!originHeader || !configuredUrl) return false;
  try {
    const origin = new URL(originHeader);
    const configured = new URL(configuredUrl);
    return origin.origin === originHeader && origin.origin === configured.origin;
  } catch {
    return false;
  }
}
