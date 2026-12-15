import { Decimal, decimalString } from "./decimal.js";
import { DefaultPcfpCalculator } from "./calculator.js";
import type {
  CalculationInput,
  CalculationResult,
  DecimalString,
  InputItem,
  PostInput,
  ReadjustmentOptions,
  ReadjustmentPostResult,
  ReadjustmentResult,
  ReequilibriumOptions,
  ReequilibriumResult,
  RepactuationPostResult,
  Warning,
} from "./types.js";

/** Interregno mínimo de 12 meses (art. 25, § 7º, da Lei nº 14.133/2021). */
const MIN_INTERVAL_MONTHS = 12;
const ANNUAL_MONTHS = new Decimal(12);

function d(value: Decimal | DecimalString | number): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

function scaled(value: DecimalString, factor: Decimal): DecimalString {
  return decimalString(d(value).times(factor));
}

function parseDate(value: string, code: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(code);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) throw new Error(code);
  return parsed;
}

/** Meses completos entre duas datas ISO (YYYY-MM-DD). */
export function monthsBetweenDates(from: string, to: string): number {
  const start = parseDate(from, "READJUSTMENT_BASE_DATE_INVALID");
  const end = parseDate(to, "READJUSTMENT_APPLICATION_DATE_INVALID");
  if (end.getTime() < start.getTime()) throw new Error("READJUSTMENT_APPLICATION_BEFORE_BASE");
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
  if (end.getUTCDate() < start.getUTCDate()) months -= 1;
  return months;
}

function scaleItems(items: InputItem[], factor: Decimal): InputItem[] {
  return items.map((item) => ({ ...item, unitValue: scaled(item.unitValue, factor) }));
}

function scaleAllowanceBases(post: PostInput, factor: Decimal): PostInput["allowances"] {
  const allowances = post.allowances;
  return {
    ...allowances,
    ...(allowances.insalubrityBase === undefined ? {} : { insalubrityBase: scaled(allowances.insalubrityBase, factor) }),
    ...(allowances.nightBase === undefined ? {} : { nightBase: scaled(allowances.nightBase, factor) }),
    ...(allowances.reducedNightHourValue === undefined ? {} : { reducedNightHourValue: scaled(allowances.reducedNightHourValue, factor) }),
  };
}

function scaleBenefits(post: PostInput, factor: Decimal): PostInput["benefits"] {
  const benefits = post.benefits;
  return {
    ...benefits,
    transportFare: scaled(benefits.transportFare, factor),
    foodAllowance: scaled(benefits.foodAllowance, factor),
    employeeCoparticipation: scaled(benefits.employeeCoparticipation, factor),
  };
}

/**
 * Reajuste em sentido estrito: aplica o índice aos insumos do Módulo 5
 * (repercutindo em custos indiretos, lucro e tributos do Módulo 6). A mão de
 * obra só é alcançada quando `applyToLabor` é habilitado manualmente.
 */
function readjustedInput(input: CalculationInput, factor: Decimal, applyToLabor: boolean): CalculationInput {
  const applyLabor = applyToLabor && !factor.eq(1);
  return {
    ...input,
    posts: input.posts.map((post) => ({
      ...(applyLabor
        ? { ...post, salaryBase: scaled(post.salaryBase, factor), allowances: scaleAllowanceBases(post, factor), benefits: scaleBenefits(post, factor) }
        : post),
      inputs: factor.eq(1) ? (post.inputs ?? []).map((item) => ({ ...item })) : scaleItems(post.inputs ?? [], factor),
    })),
    globalInputs: factor.eq(1) ? input.globalInputs.map((item) => ({ ...item })) : scaleItems(input.globalInputs, factor),
  };
}

function addWarning(warnings: Warning[], warning: Warning): void {
  if (!warnings.some((item) => item.code === warning.code && item.entityId === warning.entityId)) warnings.push(warning);
}

function postsDelta(
  input: CalculationInput,
  current: CalculationResult,
  revised: CalculationResult,
  retroactiveMonths: number,
): Array<{ postId: string; code: string; currentMonthly: DecimalString; revisedMonthly: DecimalString; monthlyDifference: DecimalString; retroactiveDifference: DecimalString }> {
  const currentContract = current.contracts[0];
  const revisedContract = revised.contracts[0];
  return input.posts.map((post) => {
    const currentMonthly = d(currentContract?.posts.find((item) => item.postId === post.id)?.contractCost ?? "0");
    const revisedMonthly = d(revisedContract?.posts.find((item) => item.postId === post.id)?.contractCost ?? "0");
    const difference = revisedMonthly.minus(currentMonthly);
    return {
      postId: post.id,
      code: post.code,
      currentMonthly: decimalString(currentMonthly),
      revisedMonthly: decimalString(revisedMonthly),
      monthlyDifference: decimalString(difference),
      retroactiveDifference: decimalString(difference.times(retroactiveMonths)),
    };
  });
}

function requireValid(result: CalculationResult, code: string): void {
  if (result.status === "INVALID") throw new Error(code);
}

/**
 * Reajuste em sentido estrito por índice (RF03). Em contratos DEMO o índice
 * incide por padrão somente sobre o Módulo 5 (+ BDI); a extensão à mão de obra
 * é opcional e gera alerta de bis in idem.
 */
export function calculateReadjustment(
  input: CalculationInput,
  options: ReadjustmentOptions,
  currentResult?: CalculationResult,
): ReadjustmentResult {
  const indexRate = d(options.indexRate ?? 0);
  if (!indexRate.isFinite() || indexRate.lt(0)) throw new Error("READJUSTMENT_INDEX_INVALID");
  const baseDate = options.baseDate ?? input.referenceDate;
  const monthsBetween = monthsBetweenDates(baseDate, options.applicationDate);
  if (monthsBetween < MIN_INTERVAL_MONTHS) throw new Error("READJUSTMENT_INTERVAL_BELOW_12_MONTHS");
  const retroactiveMonths = Math.max(0, Math.floor(options.retroactiveMonths ?? 0));
  const applyToLabor = options.applyToLabor === true;

  const current = currentResult ?? new DefaultPcfpCalculator().calculate(input);
  requireValid(current, "READJUSTMENT_BASE_RESULT_INVALID");
  const factor = new Decimal(1).plus(indexRate);
  const revisedInput = readjustedInput(input, factor, applyToLabor);
  const readjusted = new DefaultPcfpCalculator().calculate(revisedInput);
  requireValid(readjusted, "READJUSTMENT_RESULT_INVALID");

  const warnings: Warning[] = [...current.warnings, ...readjusted.warnings];
  if (applyToLabor) {
    addWarning(warnings, {
      code: "READJUSTMENT_LABOR_BIS_IN_IDEM",
      severity: "WARNING",
      message: "O índice foi aplicado também à mão de obra. Em contratos com dedicação exclusiva de mão de obra, confira o risco de bis in idem com a repactuação pela CCT.",
    });
  } else {
    addWarning(warnings, {
      code: "READJUSTMENT_INPUTS_ONLY",
      severity: "INFO",
      message: "Índice aplicado somente aos insumos do Módulo 5, com repercussão em custos indiretos, lucro e tributos (BDI). A mão de obra permanece inalterada.",
    });
  }
  const module5Total = current.contracts[0]?.modules.find((item) => item.code === "M5")?.total ?? "0";
  if (d(module5Total).isZero()) {
    addWarning(warnings, {
      code: "READJUSTMENT_NO_INDEXABLE_INPUTS",
      severity: "INFO",
      message: "Não há insumos no Módulo 5 para serem reajustados neste cenário; a variação será zero.",
    });
  }

  const currentTotal = d(current.contracts[0]?.totalMonthly ?? "0");
  const revisedTotal = d(readjusted.contracts[0]?.totalMonthly ?? "0");
  const difference = revisedTotal.minus(currentTotal);
  const posts: ReadjustmentPostResult[] = postsDelta(input, current, readjusted, retroactiveMonths)
    .map((post) => ({
      postId: post.postId,
      code: post.code,
      currentMonthly: post.currentMonthly,
      readjustedMonthly: post.revisedMonthly,
      monthlyDifference: post.monthlyDifference,
      retroactiveDifference: post.retroactiveDifference,
    }));

  return {
    indexName: options.indexName?.trim() || "Índice",
    indexRate: decimalString(indexRate),
    baseDate,
    applicationDate: options.applicationDate,
    monthsBetween,
    applyToLabor,
    retroactiveMonths,
    currentMonthlyTotal: decimalString(currentTotal),
    readjustedMonthlyTotal: decimalString(revisedTotal),
    monthlyDifference: decimalString(difference),
    retroactiveDifference: decimalString(difference.times(retroactiveMonths)),
    annualDifference: decimalString(difference.times(ANNUAL_MONTHS)),
    posts,
    currentResult: current,
    readjustedResult: readjusted,
    readjustedInput: revisedInput,
    warnings,
  };
}

function variation(value: DecimalString | number | undefined, code: string): Decimal {
  const rate = d(value ?? 0);
  if (!rate.isFinite() || rate.lte(-1)) throw new Error(code);
  return rate;
}

/**
 * Reequilíbrio econômico-financeiro / revisão (art. 25, § 5º, "c", da Lei nº
 * 14.133/2021): variação documentada de componentes, declarada pelo usuário.
 * O motor não reconhece o direito — apenas quantifica a variação informada.
 */
function reequilibratedInput(input: CalculationInput, labor: Decimal, benefits: Decimal, inputs: Decimal): CalculationInput {
  const laborFactor = new Decimal(1).plus(labor);
  const benefitsFactor = new Decimal(1).plus(benefits);
  const inputsFactor = new Decimal(1).plus(inputs);
  return {
    ...input,
    posts: input.posts.map((post) => {
      let revised: PostInput = post;
      if (!labor.isZero()) {
        revised = { ...revised, salaryBase: scaled(revised.salaryBase, laborFactor), allowances: scaleAllowanceBases(revised, laborFactor) };
      }
      if (!benefits.isZero()) revised = { ...revised, benefits: scaleBenefits(revised, benefitsFactor) };
      return { ...revised, inputs: inputs.isZero() ? (post.inputs ?? []).map((item) => ({ ...item })) : scaleItems(post.inputs ?? [], inputsFactor) };
    }),
    globalInputs: inputs.isZero() ? input.globalInputs.map((item) => ({ ...item })) : scaleItems(input.globalInputs, inputsFactor),
  };
}

export function calculateReequilibrium(
  input: CalculationInput,
  options: ReequilibriumOptions,
  currentResult?: CalculationResult,
): ReequilibriumResult {
  const labor = variation(options.variations?.labor, "REEQUILIBRIUM_LABOR_VARIATION_INVALID");
  const benefits = variation(options.variations?.benefits, "REEQUILIBRIUM_BENEFITS_VARIATION_INVALID");
  const inputs = variation(options.variations?.inputs, "REEQUILIBRIUM_INPUTS_VARIATION_INVALID");
  const retroactiveMonths = Math.max(0, Math.floor(options.retroactiveMonths ?? 0));
  const cause = options.cause?.trim() || "FATO_IMPREVISIVEL";
  const justification = options.justification?.trim() ?? "";

  const current = currentResult ?? new DefaultPcfpCalculator().calculate(input);
  requireValid(current, "REEQUILIBRIUM_BASE_RESULT_INVALID");
  const revisedInput = reequilibratedInput(input, labor, benefits, inputs);
  const revised = new DefaultPcfpCalculator().calculate(revisedInput);
  requireValid(revised, "REEQUILIBRIUM_RESULT_INVALID");

  const warnings: Warning[] = [...current.warnings, ...revised.warnings];
  addWarning(warnings, {
    code: "REEQUILIBRIUM_REQUIRES_EVIDENCE",
    severity: "WARNING",
    message: "O reequilíbrio econômico-financeiro exige demonstração do fato imprevisível (ou de seus efeitos) e da repercussão nos custos. A simulação não reconhece o direito nem substitui a instrução do processo.",
  });
  if (labor.isZero() && benefits.isZero() && inputs.isZero()) {
    addWarning(warnings, { code: "REEQUILIBRIUM_NO_VARIATION", severity: "INFO", message: "Nenhuma variação foi informada; o cenário reproduz o custo vigente." });
  }
  if (!justification) {
    addWarning(warnings, {
      code: "REEQUILIBRIUM_JUSTIFICATION_MISSING",
      severity: "WARNING",
      message: "Informe a memória/justificativa da revisão (fato, data e documentos) para instruir o processo administrativo.",
    });
  }

  const currentTotal = d(current.contracts[0]?.totalMonthly ?? "0");
  const revisedTotal = d(revised.contracts[0]?.totalMonthly ?? "0");
  const difference = revisedTotal.minus(currentTotal);
  const posts: RepactuationPostResult[] = postsDelta(input, current, revised, retroactiveMonths);

  return {
    retroactiveMonths,
    cause,
    justification,
    laborVariation: decimalString(labor),
    benefitsVariation: decimalString(benefits),
    inputsVariation: decimalString(inputs),
    currentMonthlyTotal: decimalString(currentTotal),
    revisedMonthlyTotal: decimalString(revisedTotal),
    monthlyDifference: decimalString(difference),
    retroactiveDifference: decimalString(difference.times(retroactiveMonths)),
    posts,
    currentResult: current,
    revisedResult: revised,
    revisedInput,
    warnings,
  };
}
