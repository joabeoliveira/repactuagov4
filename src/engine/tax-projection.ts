import { Decimal, decimalString } from "./decimal.js";
import { DefaultPcfpCalculator } from "./calculator.js";
import { competenceCode, competenceStartDate } from "./competence.js";
import { getTaxTransitionYearRule } from "./tax-calendar.js";
import { simulateTaxTransition } from "./tax-transition.js";
import type {
  CalculationInput,
  CalculationResult,
  DecimalString,
  TaxTransitionOptions,
  TaxTransitionYearResolution,
  Warning,
} from "./types.js";

/**
 * Opções da projeção plurianual pelo cronograma oficial CBS/IBS (Cenário 5).
 *
 * Erros documentados:
 * - `TAX_PROJECTION_MONTHS_INVALID`: `months` não é inteiro entre 1 e 360.
 * - `TAX_PROJECTION_CBS_REFERENCE_INVALID`: referência de CBS fora de [0, 1].
 * - `TAX_PROJECTION_IBS_REFERENCE_INVALID`: referência de IBS fora de [0, 1].
 * - `TAX_PROJECTION_BASE_RESULT_INVALID`: cálculo base inválido (impede simular).
 * - `COMPETENCE_DATE_INVALID`: `input.referenceDate` fora do formato AAAA-MM-DD.
 * - `TAX_CALENDAR_YEAR_OUT_OF_RANGE`: vigência alcança ano fora de 2026–2033.
 */
export interface TaxProjectionOptions {
  /** Quantidade de competências projetadas (padrão: `input.contract.durationMonths`). */
  months?: number;
  /** Alíquota de referência da CBS (fração 0–1) repassada ao cronograma. */
  cbsReferenceRate?: DecimalString;
  /** Alíquota de referência do IBS (fração 0–1) repassada ao cronograma. */
  ibsReferenceRate?: DecimalString;
  /** Demais premissas repassadas a `simulateTaxTransition` (o `targetRate` é sempre a taxa combinada do ano). */
  taxTransition?: TaxTransitionOptions;
}

/** Competência mensal projetada pelo cronograma oficial CBS/IBS. */
export interface TaxProjectionMonth {
  /** Competência no formato AAAA-MM. */
  competence: string;
  /** Primeiro dia da competência (AAAA-MM-DD). */
  referenceDate: string;
  /** Ano-calendário da competência. */
  year: number;
  /** Alíquota da CBS do ano (fração) ou `null` quando pendente. */
  cbsRate: DecimalString | null;
  /** Alíquota do IBS do ano (fração) ou `null` quando pendente. */
  ibsRate: DecimalString | null;
  /** CBS + IBS (fração) ou `null` quando o ano não é resolvível. */
  combinedRate: DecimalString | null;
  /** `true` quando o ano depende de referência não informada (resolução do Senado). */
  pending: boolean;
  /** Valor mensal vigente do contrato, sem simulação. */
  currentMonthly: DecimalString;
  /** Valor mensal simulado com a taxa combinada do ano ou `null` quando pendente. */
  simulatedMonthly: DecimalString | null;
  /** Simulado − atual (mensal) ou `null` quando pendente. */
  monthlyDifference: DecimalString | null;
}

/** Totais do ano-calendário atravessado pela vigência. */
export interface TaxProjectionYear {
  year: number;
  /** Número de competências da vigência nesse ano. */
  months: number;
  cbsRate: DecimalString | null;
  ibsRate: DecimalString | null;
  combinedRate: DecimalString | null;
  resolvable: boolean;
  pending: boolean;
  /** Valor mensal vigente (contrato atual, sem simulação). */
  currentMonthly: DecimalString;
  /** Valor mensal simulado do ano ou `null` quando pendente. */
  simulatedMonthly: DecimalString | null;
  /** Diferença mensal do ano ou `null` quando pendente. */
  monthlyDifference: DecimalString | null;
  /** Soma dos valores mensais vigentes das competências do ano. */
  currentPeriodTotal: DecimalString;
  /** Soma dos valores mensais simulados das competências do ano ou `null` quando pendente. */
  simulatedPeriodTotal: DecimalString | null;
  /** `simulatedPeriodTotal − currentPeriodTotal` ou `null` quando pendente. */
  periodDifference: DecimalString | null;
}

/** Projeção do preço mensal plurianual pelo cronograma oficial CBS/IBS. */
export interface TaxScheduleProjection {
  months: TaxProjectionMonth[];
  years: TaxProjectionYear[];
  /** Total de competências projetadas. */
  totalMonths: number;
  /** Competências em anos sem alíquota resolvida (não entram nos totais simulados). */
  pendingMonths: number;
  /** Anos pendentes de resolução do Senado (únicos, em ordem crescente). */
  pendingYears: number[];
  /** Total vigente do período (todas as competências, sem simulação). */
  currentPeriodTotal: DecimalString;
  /** Total simulado do período ou `null` quando há competências pendentes (projeção incompleta). */
  simulatedPeriodTotal: DecimalString | null;
  /** Diferença total do período ou `null` quando há competências pendentes. */
  periodDifference: DecimalString | null;
  /** Indica se o valor mensal simulado varia entre competências. */
  variesByCompetence: boolean;
  warnings: Warning[];
}

const MAX_MONTHS = 360;

function validateReference(value: DecimalString | undefined, name: "CBS" | "IBS"): void {
  if (value === undefined) return;
  let parsed: Decimal;
  try {
    parsed = new Decimal(value);
  } catch {
    throw new Error(`TAX_PROJECTION_${name}_REFERENCE_INVALID`);
  }
  if (!parsed.isFinite() || parsed.isNegative() || parsed.gt(1)) {
    throw new Error(`TAX_PROJECTION_${name}_REFERENCE_INVALID`);
  }
}

function pushUnique(target: Warning[], warning: Warning): void {
  if (!target.some((item) => item.code === warning.code && item.message === warning.message)) target.push(warning);
}

/**
 * Projeta o preço mensal de um contrato plurianual mês a mês, aplicando por
 * ano-calendário a regra oficial do cronograma CBS/IBS (`getTaxTransitionYearRule`)
 * sobre o simulador de transição existente.
 *
 * Premissa: para cada ano resolvível, a taxa de teste injetada em
 * `simulateTaxTransition` é a taxa combinada do ano (CBS + IBS), aplicada sobre
 * a base antes dos tributos; a simulação é memoizada por ano (não por mês).
 * Anos pendentes (`resolvable: false`) não recebem taxa inventada: os campos de
 * taxa combinada e valor simulado ficam `null`, os alertas do cronograma são
 * acumulados e `pendingMonths`/`pendingYears` sinalizam projeção incompleta.
 */
export function projectTaxScheduleByCompetence(
  input: CalculationInput,
  options: TaxProjectionOptions = {},
): TaxScheduleProjection {
  const months = options.months ?? input.contract.durationMonths;
  if (!Number.isInteger(months) || months <= 0 || months > MAX_MONTHS) {
    throw new Error("TAX_PROJECTION_MONTHS_INVALID");
  }
  validateReference(options.cbsReferenceRate, "CBS");
  validateReference(options.ibsReferenceRate, "IBS");

  const baseResult: CalculationResult = new DefaultPcfpCalculator().calculate(input);
  if (baseResult.status === "INVALID") throw new Error("TAX_PROJECTION_BASE_RESULT_INVALID");
  const currentMonthly = baseResult.contracts[0]?.totalMonthly ?? "0.00";

  const resolutions = new Map<number, TaxTransitionYearResolution>();
  const simulatedByYear = new Map<number, string>();
  const warnings: Warning[] = [];
  const monthResults: TaxProjectionMonth[] = [];

  for (let index = 0; index < months; index++) {
    const referenceDate = competenceStartDate(input.referenceDate, index);
    const competence = competenceCode(referenceDate);
    const year = Number(referenceDate.slice(0, 4));

    let resolution = resolutions.get(year);
    if (!resolution) {
      resolution = getTaxTransitionYearRule(year, {
        cbsReferenceRate: options.cbsReferenceRate,
        ibsReferenceRate: options.ibsReferenceRate,
      });
      resolutions.set(year, resolution);
      for (const warning of resolution.warnings) pushUnique(warnings, warning);
    }

    const pending = !resolution.resolvable;
    let combinedRate: string | null = null;
    let simulatedMonthly: string | null = null;
    let monthlyDifference: string | null = null;

    if (!pending && resolution.cbsRate !== null && resolution.ibsRate !== null) {
      combinedRate = new Decimal(resolution.cbsRate).plus(resolution.ibsRate).toString();
      let simulated = simulatedByYear.get(year);
      if (simulated === undefined) {
        const projection = simulateTaxTransition(
          input,
          { ...(options.taxTransition ?? {}), targetRate: combinedRate },
          baseResult,
        );
        simulated = projection.simulatedMonthlyTotal;
        simulatedByYear.set(year, simulated);
        for (const warning of projection.warnings) pushUnique(warnings, warning);
      }
      simulatedMonthly = simulated;
      monthlyDifference = decimalString(new Decimal(simulated).minus(currentMonthly));
    }

    monthResults.push({
      competence,
      referenceDate,
      year,
      cbsRate: resolution.cbsRate,
      ibsRate: resolution.ibsRate,
      combinedRate,
      pending,
      currentMonthly,
      simulatedMonthly,
      monthlyDifference,
    });
  }

  const yearOrder = [...new Set(monthResults.map((month) => month.year))];
  const yearResults: TaxProjectionYear[] = yearOrder.map((year) => {
    const resolution = resolutions.get(year)!;
    const yearMonths = monthResults.filter((month) => month.year === year);
    const pending = !resolution.resolvable;
    const currentPeriodTotal = yearMonths.reduce(
      (sum, month) => sum.plus(month.currentMonthly),
      new Decimal(0),
    );
    const combinedRate = pending
      ? null
      : new Decimal(resolution.cbsRate ?? 0).plus(resolution.ibsRate ?? 0).toString();
    const simulatedMonthly = pending ? null : (simulatedByYear.get(year) ?? null);
    const simulatedPeriodTotal = simulatedMonthly === null
      ? null
      : decimalString(new Decimal(simulatedMonthly).times(yearMonths.length));
    return {
      year,
      months: yearMonths.length,
      cbsRate: resolution.cbsRate,
      ibsRate: resolution.ibsRate,
      combinedRate,
      resolvable: resolution.resolvable,
      pending,
      currentMonthly,
      simulatedMonthly,
      monthlyDifference: simulatedMonthly === null
        ? null
        : decimalString(new Decimal(simulatedMonthly).minus(currentMonthly)),
      currentPeriodTotal: decimalString(currentPeriodTotal),
      simulatedPeriodTotal,
      periodDifference: simulatedPeriodTotal === null
        ? null
        : decimalString(new Decimal(simulatedPeriodTotal).minus(currentPeriodTotal)),
    };
  });

  const pendingMonths = monthResults.filter((month) => month.pending).length;
  const pendingYears = yearResults.filter((item) => item.pending).map((item) => item.year);
  const complete = pendingMonths === 0;
  const currentPeriodTotal = monthResults.reduce(
    (sum, month) => sum.plus(month.currentMonthly),
    new Decimal(0),
  );
  const simulatedPeriodTotal = complete
    ? monthResults.reduce(
      (sum, month) => sum.plus(month.simulatedMonthly ?? "0"),
      new Decimal(0),
    )
    : null;
  const firstSimulated = monthResults[0]?.simulatedMonthly ?? null;
  const variesByCompetence = monthResults.some((month) => month.simulatedMonthly !== firstSimulated);

  return {
    months: monthResults,
    years: yearResults,
    totalMonths: months,
    pendingMonths,
    pendingYears,
    currentPeriodTotal: decimalString(currentPeriodTotal),
    simulatedPeriodTotal: simulatedPeriodTotal === null ? null : decimalString(simulatedPeriodTotal),
    periodDifference: simulatedPeriodTotal === null
      ? null
      : decimalString(simulatedPeriodTotal.minus(currentPeriodTotal)),
    variesByCompetence,
    warnings,
  };
}
