import { Decimal, decimalString } from "./decimal.js";
import { DefaultPcfpCalculator } from "./calculator.js";
import type { CalculationInput, CalculationResult, CompetenceMonthResult, CompetenceResult, Warning } from "./types.js";

const MAX_MONTHS = 360;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Primeiro dia da competência informada, deslocado em `offsetMonths`. */
export function competenceStartDate(referenceDate: string, offsetMonths = 0): string {
  if (!DATE.test(referenceDate)) throw new Error("COMPETENCE_DATE_INVALID");
  const parsed = new Date(`${referenceDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) throw new Error("COMPETENCE_DATE_INVALID");
  const first = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth() + offsetMonths, 1));
  return first.toISOString().slice(0, 10);
}

/** Código da competência no formato AAAA-MM. */
export function competenceCode(referenceDate: string): string {
  if (!DATE.test(referenceDate)) throw new Error("COMPETENCE_DATE_INVALID");
  return referenceDate.slice(0, 7);
}

/**
 * Calcula o preço mês a mês resolvendo os parâmetros pela vigência de cada
 * competência (RF02 — "cálculo mensal por competência"). A primeira competência
 * é o mês da data de referência (orçamento estimado); os meses seguintes seguem
 * a vigência contratada. Quando a vigência cruza marcos tributários cadastrados
 * em `parameters` (por `effectiveFrom`/`effectiveTo`), o preço mensal varia.
 */
export function calculateByCompetence(input: CalculationInput, options: { months?: number } = {}): CompetenceResult {
  const months = options.months ?? input.contract.durationMonths;
  if (!Number.isInteger(months) || months <= 0 || months > MAX_MONTHS) throw new Error("COMPETENCE_MONTHS_INVALID");
  const calculator = new DefaultPcfpCalculator();
  const results: CalculationResult[] = [];
  const monthResults: CompetenceMonthResult[] = [];
  const warnings: Warning[] = [];
  for (let index = 0; index < months; index++) {
    const referenceDate = competenceStartDate(input.referenceDate, index);
    const result = calculator.calculate({ ...input, referenceDate });
    if (result.status === "INVALID") throw new Error("COMPETENCE_RESULT_INVALID");
    results.push(result);
    monthResults.push({
      competence: competenceCode(referenceDate),
      referenceDate,
      totalMonthly: result.contracts[0]?.totalMonthly ?? "0.00",
      status: result.status,
    });
    for (const warning of result.warnings) {
      if (!warnings.some((item) => item.code === warning.code && item.message === warning.message)) warnings.push(warning);
    }
  }
  const totalPeriod = monthResults.reduce((sum, month) => sum.plus(month.totalMonthly), new Decimal(0));
  const first = monthResults[0]?.totalMonthly ?? "0.00";
  return {
    months: monthResults,
    totalPeriod: decimalString(totalPeriod),
    variesByCompetence: monthResults.some((month) => month.totalMonthly !== first),
    warnings,
    results,
  };
}
