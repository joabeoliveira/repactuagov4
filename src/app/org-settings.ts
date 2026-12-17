export const ORG_SETTINGS_STORAGE_KEY = "planilhagov:org-settings:v1";

export interface OrgSettings {
  organizationName: string;
  uasg: string;
  defaultMunicipality: string;
  defaultIssPercent: string;
  defaultDurationMonths: number;
}

export const DEFAULT_ORG_SETTINGS: OrgSettings = {
  organizationName: "",
  uasg: "",
  defaultMunicipality: "",
  defaultIssPercent: "5.00",
  defaultDurationMonths: 12,
};

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function sanitizeIssPercent(value: unknown): string {
  if (typeof value === "number") {
    if (Number.isFinite(value) && value >= 0 && value <= 10) {
      return value.toFixed(2);
    }
    return DEFAULT_ORG_SETTINGS.defaultIssPercent;
  }
  if (typeof value === "string") {
    const normalized = value.trim().replace(",", ".");
    if (!normalized) return DEFAULT_ORG_SETTINGS.defaultIssPercent;
    const parsed = Number(normalized);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 10) {
      return parsed.toFixed(2);
    }
  }
  return DEFAULT_ORG_SETTINGS.defaultIssPercent;
}

function sanitizeDurationMonths(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value.trim()) : Number.NaN;
  if (!Number.isFinite(parsed)) return DEFAULT_ORG_SETTINGS.defaultDurationMonths;
  const rounded = Math.round(parsed);
  if (rounded < 1 || rounded > 120) return DEFAULT_ORG_SETTINGS.defaultDurationMonths;
  return rounded;
}

export function sanitizeOrgSettings(raw: unknown): OrgSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_ORG_SETTINGS };
  }
  const record = raw as Record<string, unknown>;
  return {
    organizationName: sanitizeText(record.organizationName, 160),
    uasg: sanitizeText(record.uasg, 20),
    defaultMunicipality: sanitizeText(record.defaultMunicipality, 100),
    defaultIssPercent: sanitizeIssPercent(record.defaultIssPercent),
    defaultDurationMonths: sanitizeDurationMonths(record.defaultDurationMonths),
  };
}

export function loadOrgSettings(): OrgSettings {
  if (typeof window === "undefined" || !window.localStorage) {
    return { ...DEFAULT_ORG_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(ORG_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ORG_SETTINGS };
    return sanitizeOrgSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_ORG_SETTINGS };
  }
}

export function saveOrgSettings(settings: OrgSettings): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const sanitized = sanitizeOrgSettings(settings);
    window.localStorage.setItem(ORG_SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignora falhas de armazenamento local (ex.: modo privado ou cota excedida).
  }
}
