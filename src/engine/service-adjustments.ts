import { Decimal, decimalString } from "./decimal.js";
import { monthsBetweenDates } from "./readjustment.js";
import { calculateServicePlan } from "./service-plan.js";
import type {
  ServiceAdjustmentItemResult,
  ServicePlanInput,
  ServicePlanResult,
  ServiceReadjustmentOptions,
  ServiceReadjustmentResult,
  ServiceReequilibriumOptions,
  ServiceReequilibriumResult,
  ServiceRenewalOptions,
  ServiceRenewalResult,
  ServiceRenewalYearResult,
  Warning,
} from "./types.js";

const MIN_INTERVAL_MONTHS = 12;
const ANNUAL_MONTHS = new Decimal(12);

function d(value: Decimal | string | number): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

function addWarning(warnings: Warning[], warning: Warning): void {
  if (!warnings.some((item) => item.code === warning.code)) warnings.push(warning);
}

function requireValid(result: ServicePlanResult, code: string): void {
  if (result.status === "INVALID") throw new Error(code);
}

function adjustedItems(current: ServicePlanResult, adjusted: ServicePlanResult): ServiceAdjustmentItemResult[] {
  return current.items.map((item, index) => {
    const revised = adjusted.items[index];
    const currentMonthly = d(item.directMonthlyCost);
    const adjustedMonthly = d(revised?.directMonthlyCost ?? item.directMonthlyCost);
    return {
      id: item.id,
      code: item.code,
      description: item.description,
      currentUnitCost: item.directUnitCost,
      adjustedUnitCost: revised?.directUnitCost ?? item.directUnitCost,
      currentMonthly: decimalString(currentMonthly),
      adjustedMonthly: decimalString(adjustedMonthly),
      monthlyDifference: decimalString(adjustedMonthly.minus(currentMonthly)),
    };
  });
}

function scaledInput(input: ServicePlanInput, factor: Decimal): ServicePlanInput {
  return {
    ...input,
    items: input.items.map((item) => ({ ...item, directUnitCost: decimalString(d(item.directUnitCost).times(factor)) })),
  };
}

/**
 * Reajuste em sentido estrito dos itens de serviço (art. 25, § 7º, da Lei nº
 * 14.133/2021): aplica o índice ao custo direto unitário de cada item; o BDI
 * (custos indiretos, lucro e tributos do Módulo 6) repercute automaticamente.
 * No regime Sem DEMO o custo direto já reúne mão de obra e materiais, então o
 * índice alcança todo o custo direto.
 */
export function calculateServiceReadjustment(
  input: ServicePlanInput,
  options: ServiceReadjustmentOptions,
  currentResult?: ServicePlanResult,
): ServiceReadjustmentResult {
  const indexRate = d(options.indexRate ?? 0);
  if (!indexRate.isFinite() || indexRate.lt(0)) throw new Error("READJUSTMENT_INDEX_INVALID");
  const baseDate = options.baseDate ?? input.referenceDate;
  const monthsBetween = monthsBetweenDates(baseDate, options.applicationDate);
  if (monthsBetween < MIN_INTERVAL_MONTHS) throw new Error("READJUSTMENT_INTERVAL_BELOW_12_MONTHS");
  const retroactiveMonths = Math.max(0, Math.floor(options.retroactiveMonths ?? 0));

  const current = currentResult ?? calculateServicePlan(input);
  requireValid(current, "READJUSTMENT_BASE_RESULT_INVALID");
  const readjustedInput = scaledInput(input, new Decimal(1).plus(indexRate));
  const readjusted = calculateServicePlan(readjustedInput);
  requireValid(readjusted, "READJUSTMENT_RESULT_INVALID");

  const warnings: Warning[] = [...current.warnings, ...readjusted.warnings];
  addWarning(warnings, {
    code: "READJUSTMENT_SERVICE_DIRECT_COSTS",
    severity: "INFO",
    message: "Índice aplicado ao custo direto unitário dos itens de serviço, com repercussão no BDI (custos indiretos, lucro e tributos).",
  });

  const currentTotal = d(current.totalMonthly);
  const readjustedTotal = d(readjusted.totalMonthly);
  const difference = readjustedTotal.minus(currentTotal);

  return {
    indexName: options.indexName?.trim() || "Índice",
    indexRate: decimalString(indexRate),
    baseDate,
    applicationDate: options.applicationDate,
    monthsBetween,
    retroactiveMonths,
    currentMonthlyTotal: decimalString(currentTotal),
    readjustedMonthlyTotal: decimalString(readjustedTotal),
    monthlyDifference: decimalString(difference),
    retroactiveDifference: decimalString(difference.times(retroactiveMonths)),
    annualDifference: decimalString(difference.times(ANNUAL_MONTHS)),
    items: adjustedItems(current, readjusted),
    readjustedInput,
    readjustedResult: readjusted,
    warnings,
  };
}

/**
 * Reequilíbrio econômico-financeiro / revisão (art. 25, § 5º, "c", da Lei nº
 * 14.133/2021) no regime Sem DEMO: variação documentada informada pelo usuário
 * sobre o custo direto unitário de todos os itens. O motor não reconhece o
 * direito — apenas quantifica a variação declarada e exige memória.
 */
export function calculateServiceReequilibrium(
  input: ServicePlanInput,
  options: ServiceReequilibriumOptions,
  currentResult?: ServicePlanResult,
): ServiceReequilibriumResult {
  const variation = d(options.variation ?? 0);
  if (!variation.isFinite() || variation.lte(-1)) throw new Error("REEQUILIBRIUM_VARIATION_INVALID");
  const retroactiveMonths = Math.max(0, Math.floor(options.retroactiveMonths ?? 0));
  const cause = options.cause?.trim() || "FATO_IMPREVISIVEL";
  const justification = options.justification?.trim() ?? "";

  const current = currentResult ?? calculateServicePlan(input);
  requireValid(current, "REEQUILIBRIUM_BASE_RESULT_INVALID");
  const revisedInput = scaledInput(input, new Decimal(1).plus(variation));
  const revised = calculateServicePlan(revisedInput);
  requireValid(revised, "REEQUILIBRIUM_RESULT_INVALID");

  const warnings: Warning[] = [...current.warnings, ...revised.warnings];
  addWarning(warnings, {
    code: "REEQUILIBRIUM_REQUIRES_EVIDENCE",
    severity: "WARNING",
    message: "O reequilíbrio econômico-financeiro exige demonstração do fato imprevisível (ou de seus efeitos) e da repercussão nos custos. A simulação não reconhece o direito nem substitui a instrução do processo.",
  });
  if (variation.isZero()) {
    addWarning(warnings, { code: "REEQUILIBRIUM_NO_VARIATION", severity: "INFO", message: "Nenhuma variação foi informada; o cenário reproduz o custo vigente." });
  }
  if (!justification) {
    addWarning(warnings, {
      code: "REEQUILIBRIUM_JUSTIFICATION_MISSING",
      severity: "WARNING",
      message: "Informe a memória/justificativa da revisão (fato, data e documentos) para instruir o processo administrativo.",
    });
  }

  const currentTotal = d(current.totalMonthly);
  const revisedTotal = d(revised.totalMonthly);
  const difference = revisedTotal.minus(currentTotal);

  return {
    variation: decimalString(variation),
    cause,
    justification,
    retroactiveMonths,
    currentMonthlyTotal: decimalString(currentTotal),
    revisedMonthlyTotal: decimalString(revisedTotal),
    monthlyDifference: decimalString(difference),
    retroactiveDifference: decimalString(difference.times(retroactiveMonths)),
    annualDifference: decimalString(difference.times(ANNUAL_MONTHS)),
    items: adjustedItems(current, revised),
    revisedInput,
    revisedResult: revised,
    warnings,
  };
}

/**
 * Renovação (prorrogação) no regime Sem DEMO. Não há provisões de rescisão a
 * expurgar: a prorrogação mantém custo direto e BDI e, se informado, aplica o
 * índice anual a cada aniversário. A projeção é orientativa e não reconhece
 * direito à prorrogação.
 */
export function projectServiceRenewal(
  input: ServicePlanInput,
  options: ServiceRenewalOptions = {},
  currentResult?: ServicePlanResult,
): ServiceRenewalResult {
  const extensionMonths = Math.floor(options.extensionMonths ?? 12);
  if (!Number.isFinite(extensionMonths) || extensionMonths < 1 || extensionMonths > 120) throw new Error("RENEWAL_EXTENSION_INVALID");
  const indexRate = d(options.indexRate ?? 0);
  if (!indexRate.isFinite() || indexRate.lt(0)) throw new Error("RENEWAL_INDEX_INVALID");

  const current = currentResult ?? calculateServicePlan(input);
  requireValid(current, "RENEWAL_BASE_RESULT_INVALID");
  const baseMonthly = d(current.totalMonthly);

  const years: ServiceRenewalYearResult[] = [];
  let remaining = extensionMonths;
  let year = 2;
  let factor = new Decimal(1);
  let extensionTotal = new Decimal(0);
  while (remaining > 0) {
    const months = Math.min(12, remaining);
    factor = factor.times(new Decimal(1).plus(indexRate));
    const monthly = baseMonthly.times(factor);
    const annual = monthly.times(months);
    years.push({ year, months, monthlyTotal: decimalString(monthly), annualTotal: decimalString(annual) });
    extensionTotal = extensionTotal.plus(annual);
    remaining -= months;
    year += 1;
  }

  const warnings: Warning[] = [...current.warnings];
  addWarning(warnings, {
    code: "RENEWAL_SERVICE_NO_PROVISIONS",
    severity: "INFO",
    message: "No regime Sem DEMO não há provisões de rescisão a expurgar: a prorrogação mantém custo direto e BDI, com o índice informado aplicado a cada aniversário.",
  });
  if (indexRate.isZero()) {
    addWarning(warnings, {
      code: "RENEWAL_SERVICE_WITHOUT_INDEX",
      severity: "INFO",
      message: "Nenhum índice foi informado; os anos projetados repetem o valor mensal atual.",
    });
  }

  return {
    indexName: options.indexName?.trim() || "Índice",
    indexRate: decimalString(indexRate),
    extensionMonths,
    baseMonthlyTotal: decimalString(baseMonthly),
    years,
    extensionTotal: decimalString(extensionTotal),
    warnings,
  };
}
