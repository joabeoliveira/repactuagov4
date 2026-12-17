export type CctCatalogInput = {
  mediatorRegistration: string;
  laborUnionCategory: string;
  employerUnion: string;
  state: string;
  validFrom: string;
  validTo: string;
  documentUrl: string;
  territorialScope: string;
  reviewNote: string;
};

const STATES = new Set("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "));
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CctCatalogError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

function validDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function textField(value: unknown, label: string, max: number, required = true): string {
  if (value === undefined && !required) return "";
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) {
    throw new CctCatalogError(`Informe ${label} com até ${max} caracteres.`, 400);
  }
  return value.trim();
}

export function parseCctCatalogInput(value: unknown): CctCatalogInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new CctCatalogError("Envie uma referência de CCT válida.", 400);
  const record = value as Record<string, unknown>;
  const mediatorRegistration = textField(record.mediatorRegistration, "o número de registro", 80).toUpperCase();
  const laborUnionCategory = textField(record.laborUnionCategory, "o sindicato laboral ou categoria", 180);
  const employerUnion = textField(record.employerUnion, "o sindicato patronal ou empresa", 180);
  const state = textField(record.state, "a UF", 2).toUpperCase();
  if (!STATES.has(state)) throw new CctCatalogError("Selecione uma UF válida.", 400);
  const validFrom = textField(record.validFrom, "o início da vigência", 10);
  const validTo = textField(record.validTo, "o fim da vigência", 10);
  if (!validDate(validFrom) || !validDate(validTo) || validTo < validFrom) {
    throw new CctCatalogError("Informe um período de vigência válido.", 400);
  }
  const documentUrl = textField(record.documentUrl, "a URL do documento", 2048);
  let url: URL;
  try { url = new URL(documentUrl); }
  catch { throw new CctCatalogError("Informe uma URL http ou https válida.", 400); }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new CctCatalogError("Informe uma URL http ou https válida.", 400);
  return {
    mediatorRegistration, laborUnionCategory, employerUnion, state, validFrom, validTo,
    documentUrl: url.href,
    territorialScope: textField(record.territorialScope, "a abrangência territorial", 1800, false),
    reviewNote: textField(record.reviewNote, "a nota de revisão", 1000, false),
  };
}
