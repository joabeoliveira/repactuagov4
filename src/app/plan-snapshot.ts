import type { CalculationInput } from "@/engine/types";
import type { AuditNotes } from "./audit-panel";
import type { CctLibraryRecord } from "./cct-library-panel";
import type { ProcurementSettings } from "./procurement-mode";
import type { createTaxProfileDrafts } from "./tax-profiles";

export type PlanSnapshot = {
  schemaVersion: 1;
  engineVersion: string;
  input: CalculationInput;
  taxProfileDrafts: ReturnType<typeof createTaxProfileDrafts>;
  manuallyAdjustedCoverage: string[];
  activeStep: 1 | 2 | 3 | 4;
  expandedModules: string[];
  auditNotes: AuditNotes;
  benefitReferences: Record<string, { source: string; date: string }>;
  cctRecords: CctLibraryRecord[];
  procurement?: ProcurementSettings;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isText(value: unknown, max = 500): value is string {
  return typeof value === "string" && value.length <= max;
}

function optional(value: unknown, check: (candidate: unknown) => boolean): boolean {
  return value === undefined || check(value);
}

function boundedArray(value: unknown, max: number, check: (candidate: unknown) => boolean): boolean {
  return Array.isArray(value) && value.length <= max && value.every(check);
}

function isNumber(value: unknown): value is string | number {
  return (typeof value === "number" && Number.isFinite(value)) ||
    (typeof value === "string" && value.length > 0 && value.length <= 40 && Number.isFinite(Number(value)) && /^-?\d+(?:\.\d+)?$/.test(value));
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isItem(value: unknown): boolean {
  return isRecord(value) && isNumber(value.quantity) && isNumber(value.unitValue) &&
    optional(value.residualValue, isNumber) && optional(value.usefulLifeMonths, isNumber) &&
    optional(value.id, (v) => isText(v, 100)) && optional(value.code, (v) => isText(v, 100)) &&
    optional(value.label, (v) => isText(v, 300)) && optional(value.category, (v) => isText(v, 100)) &&
    optional(value.postId, (v) => isText(v, 100)) &&
    optional(value.priceSource, (v) => isText(v, 2000)) &&
    optional(value.sourceDate, isIsoDate) && optional(value.researchedAt, isIsoDate) &&
    optional(value.certificateExpiresAt, isIsoDate) &&
    optional(value.allocationReason, (v) => isText(v, 2000)) && optional(value.unit, (v) => isText(v, 100)) &&
    optional(value.technicalSpecification, (v) => isText(v, 2000)) && optional(value.sizeReference, (v) => isText(v, 200)) &&
    optional(value.certificateNumber, (v) => isText(v, 200)) &&
    optional(value.replacementFrequencyMonths, isNumber) &&
    optional(value.allocation, (v) => ["EMPLOYEE", "POST", "GLOBAL"].includes(String(v))) &&
    optional(value.eligiblePostIds, (v) => boundedArray(v, 200, (id) => isText(id, 100)));
}

function isPost(value: unknown): boolean {
  if (!isRecord(value) || !isText(value.id, 100) || !isText(value.code, 100) ||
    !isText(value.role) || !isNumber(value.quantity) || !isText(value.schedule, 100) ||
    !isNumber(value.coverageFactor) || !isNumber(value.salaryBase) ||
    !isRecord(value.allowances) || !isRecord(value.benefits) || !isRecord(value.replacement)) return false;
  const allowances = value.allowances;
  const benefits = value.benefits;
  const replacement = value.replacement;
  if (![allowances.insalubrityRate, allowances.dangerRate, allowances.nightRate].every(isNumber) ||
    !optional(allowances.insalubrityBase, isNumber) || !optional(allowances.nightBase, isNumber) ||
    !optional(allowances.reducedNightHourValue, isNumber) ||
    !optional(allowances.other, (v) => boundedArray(v, 100, (item) => isRecord(item) && isText(item.code, 100) &&
      isText(item.label, 300) && isNumber(item.value) && optional(item.eligibleForCharges, (flag) => typeof flag === "boolean")))) return false;
  if (![benefits.transportFare, benefits.transportTripsPerDay, benefits.foodAllowance, benefits.employeeCoparticipation].every(isNumber)) return false;
  if (!optional(benefits.transportRoute, (v) => isText(v, 500)) || !optional(benefits.agreementReference, (v) => isText(v, 500)) ||
    !optional(benefits.other, (v) => boundedArray(v, 100, (item) => isRecord(item) && isText(item.code, 100) && isText(item.label, 300) && isNumber(item.value)))) return false;
  if (![replacement.vacationSubstitute, replacement.intradaySubstitute].every((v) => typeof v === "boolean") ||
    !["legalAbsence", "paternity", "accident", "maternity"].every((key) => optional(replacement[key], (v) => typeof v === "boolean"))) return false;
  return optional(value.inputs, (v) => boundedArray(v, 500, isItem));
}

function isAuditNote(value: unknown): boolean {
  if (!isRecord(value) || !isText(value.text, 10000) || !isText(value.scenario, 100000) || !isRecord(value.warning)) return false;
  const warning = value.warning;
  return isText(warning.code, 100) && (warning.severity === "INFO" || warning.severity === "WARNING") &&
    isText(warning.message, 2000) && (warning.entityId === undefined || isText(warning.entityId, 100)) &&
    (warning.justification === undefined || isText(warning.justification, 2000));
}

function isCctRecord(value: unknown): value is CctLibraryRecord {
  if (!isRecord(value) || !isText(value.id, 100) || !isText(value.mediatorRegistration, 80) ||
    !isText(value.laborUnionCategory, 180) || !isText(value.employerUnion, 180) ||
    !/^[A-Z]{2}$/.test(String(value.state)) || !isIsoDate(value.validFrom) || !isIsoDate(value.validTo) ||
    !isText(value.documentUrl, 2048) || value.status !== "PENDENTE_CONFERENCIA" ||
    !optional(value.territorialScope, (candidate) => isText(candidate, 1800)) ||
    !optional(value.reviewNote, (candidate) => isText(candidate, 1000))) return false;
  const allowedStates = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
  if (!allowedStates.includes(String(value.state)) || value.validTo < value.validFrom) return false;
  try {
    const url = new URL(String(value.documentUrl));
    return url.protocol === "http:" || url.protocol === "https:";
  } catch { return false; }
}

function isCalculationInput(value: unknown): value is CalculationInput {
  if (!isRecord(value) || !isText(value.calculationId, 100) || !isIsoDate(value.referenceDate) ||
    value.regime !== "DEMO" || !isRecord(value.contract) || !Array.isArray(value.posts) ||
    !Array.isArray(value.parameters) || !Array.isArray(value.globalInputs) ||
    !isRecord(value.taxProfile) || !["LUCRO_REAL", "LUCRO_PRESUMIDO", "SIMPLES_ANEXO_IV", "DESONERADO_CPRB"].includes(String(value.taxProfile.type))) return false;
  if (!isText(value.contract.municipalityId, 100) || !isNumber(value.contract.issRate) ||
    typeof value.contract.durationMonths !== "number" || !Number.isInteger(value.contract.durationMonths) ||
    !isNumber(value.contract.workingDaysPerMonth)) return false;
  const profile = value.taxProfile;
  if (profile.type === "LUCRO_REAL" && (!isNumber(profile.effectivePis) || !isNumber(profile.effectiveCofins))) return false;
  if (profile.type === "LUCRO_PRESUMIDO" && (!isNumber(profile.pis) || !isNumber(profile.cofins))) return false;
  if (profile.type === "SIMPLES_ANEXO_IV" && (!isNumber(profile.pis) || !isNumber(profile.cofins))) return false;
  if (profile.type === "DESONERADO_CPRB" && (!isNumber(profile.cprb) || !isNumber(profile.reoneration))) return false;
  if (!value.posts.every(isPost) || !value.globalInputs.every(isItem)) return false;
  if (value.posts.length > 200 || value.parameters.length > 1000 || value.globalInputs.length > 1000) return false;
  return value.parameters.every((parameter) => isRecord(parameter) && isText(parameter.id, 100) &&
    isText(parameter.code, 100) && isNumber(parameter.value) && isIsoDate(parameter.effectiveFrom) &&
    (parameter.effectiveTo === undefined || parameter.effectiveTo === null || isIsoDate(parameter.effectiveTo)) &&
    optional(parameter.unit, (v) => isText(v, 100)) && optional(parameter.regime, (v) => isText(v, 50)) &&
    optional(parameter.municipalityId, (v) => isText(v, 100)) && optional(parameter.activity, (v) => isText(v, 200)) &&
    optional(parameter.source, (v) => isText(v, 2000)) && optional(parameter.legalReference, (v) => isText(v, 2000)) &&
    optional(parameter.status, (v) => ["DRAFT", "HOMOLOGATED", "REVOKED"].includes(String(v))) &&
    optional(parameter.base, (v) => ["SALARY_BASE", "MODULE1", "MODULE1_PLUS_21", "FGTS_BASE", "CUSTOM"].includes(String(v))));
}

function isQuantityMap(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= 200 && entries.every(([key, qty]) => isText(key, 100) && (qty === "" || isNumber(qty)));
}

function isProcurementSettings(value: unknown): value is ProcurementSettings {
  if (!isRecord(value)) return false;
  if (!["LICITACAO", "DISPENSA", "SRP"].includes(String(value.mode))) return false;
  if (!isRecord(value.dispensa)) return false;
  if (!["VALOR_SERVICOS", "EMERGENCIAL", "OUTRA"].includes(String(value.dispensa.hypothesis))) return false;
  if (!isText(value.dispensa.valueLimit, 40) || (value.dispensa.valueLimit !== "" && !isNumber(value.dispensa.valueLimit))) return false;
  if (!isText(value.dispensa.legalBasisNote, 2000)) return false;
  if (!isRecord(value.srp)) return false;
  if (!isQuantityMap(value.srp.maxQuantityByPost)) return false;
  if (typeof value.srp.ataMonths !== "number" || !Number.isInteger(value.srp.ataMonths) || value.srp.ataMonths < 1 || value.srp.ataMonths > 120) return false;
  return optional(value.srp.minQuantityByPost, isQuantityMap);
}

export function isPlanSnapshot(value: unknown): value is PlanSnapshot {
  if (!isRecord(value) || value.schemaVersion !== 1 || !isText(value.engineVersion, 100) || !isCalculationInput(value.input) ||
    typeof value.activeStep !== "number" || ![1, 2, 3, 4].includes(value.activeStep) || !Array.isArray(value.manuallyAdjustedCoverage) ||
    !value.manuallyAdjustedCoverage.every((id) => isText(id, 100)) || !Array.isArray(value.expandedModules) ||
    !value.expandedModules.every((code) => isText(code, 50)) || !isRecord(value.auditNotes) ||
    !isRecord(value.benefitReferences) || Object.keys(value.benefitReferences).length > 1000 || !Array.isArray(value.cctRecords) || value.cctRecords.length > 100 || !value.cctRecords.every(isCctRecord) ||
    !isRecord(value.taxProfileDrafts) || !optional(value.procurement, isProcurementSettings)) return false;
  const drafts = value.taxProfileDrafts;
  if (!isRecord(drafts.LUCRO_PRESUMIDO) || !isRecord(drafts.LUCRO_REAL) ||
    !isNumber(drafts.LUCRO_PRESUMIDO.pis) || !isNumber(drafts.LUCRO_PRESUMIDO.cofins) ||
    !isNumber(drafts.LUCRO_REAL.effectivePis) || !isNumber(drafts.LUCRO_REAL.effectiveCofins)) return false;
  return Object.keys(value.auditNotes).length <= 500 && Object.entries(value.auditNotes).every(([key, note]) => isText(key, 1000) && isAuditNote(note)) &&
    value.manuallyAdjustedCoverage.length <= 200 && value.expandedModules.length <= 200 &&
    Object.entries(value.benefitReferences).every(([key, reference]) => isText(key, 200) && isRecord(reference) &&
    isText(reference.source, 2000) && isText(reference.date, 10) && (reference.date === "" || isIsoDate(reference.date)));
}
