import { Decimal, decimalString } from "./decimal.js";
import { DefaultPcfpCalculator } from "./calculator.js";
import { auditTaxTransition } from "./validation.js";
import type {
  CalculationInput,
  CalculationResult,
  ModuleResult,
  PostResult,
  TaxProfile,
  TaxTransitionOptions,
  TaxTransitionPostResult,
  TaxTransitionProjection,
} from "./types.js";

const TWELVE = new Decimal(12);
const DEFAULT_TARGET_RATE = new Decimal("0.063");

function value(module: ModuleResult | undefined, code: string): Decimal {
  return new Decimal(module?.rubrics.find((row) => row.code === code)?.value ?? 0);
}

function rate(module: ModuleResult | undefined, code: string): Decimal {
  return new Decimal(module?.rubrics.find((row) => row.code === code)?.rate ?? 0);
}

function percentage(numerator: Decimal, denominator: Decimal): string {
  return denominator.isZero() ? "0.00" : numerator.div(denominator).times(100).toDecimalPlaces(2).toFixed(2);
}

function changePercentage(difference: Decimal, current: Decimal): string | null {
  return current.isZero() ? null : difference.div(current).times(100).toDecimalPlaces(2).toFixed(2);
}

function requireRate(value: Decimal, name: string): void {
  if (!value.isFinite() || value.isNegative() || value.gt(1)) throw new Error(`TAX_TRANSITION_${name}_INVALID`);
}

function modulesFor(post: PostResult, code: string): ModuleResult | undefined {
  return post.contractModules?.find((module) => module.code === code)
    ?? post.modules.find((module) => module.code === code);
}

function directLaborMonthly(post: PostResult): Decimal {
  const employees = new Decimal(post.quantity).times(post.coverageFactor);
  return post.modules
    .filter((module) => ["M1", "M2.1", "M2.2", "M2.3", "M3", "M4"].includes(module.code))
    .reduce((sum, module) => sum.plus(module.total), new Decimal(0))
    .times(employees);
}

function directInputsMonthly(post: PostResult): Decimal {
  const groupInputs = post.contractModules?.find((module) => module.code === "M5");
  if (groupInputs) return new Decimal(groupInputs.total);
  return new Decimal(post.modules.find((module) => module.code === "M5")?.total ?? 0)
    .times(post.quantity).times(post.coverageFactor);
}

function beforeTaxBase(module: ModuleResult | undefined): Decimal {
  return value(module, "M6_SUBTOTAL_M1_M5")
    .plus(value(module, "M6_INDIRECT_COST"))
    .plus(value(module, "M6_PROFIT"));
}

function retainedInsideRate(module: ModuleResult | undefined, regime: TaxProfile["type"], hybrid: boolean, hybridRetainedRate: Decimal): Decimal {
  if (regime === "SIMPLES_ANEXO_IV" && hybrid) {
    return rate(module, "M6_TAX_IN_ISS");
  }
  return (module?.rubrics ?? []).reduce((sum, row) => {
    if (!row.code.startsWith("M6_TAX_IN_")) return sum;
    if (row.code === "M6_TAX_IN_PIS" || row.code === "M6_TAX_IN_COFINS") return sum;
    return sum.plus(row.rate ?? 0);
  }, new Decimal(0));
}

function simulatedPostPrice(
  before: Decimal,
  module: ModuleResult | undefined,
  targetRate: Decimal,
  includeInIssBase: boolean,
  regime: TaxProfile["type"],
  hybrid: boolean,
  hybridRetainedRate: Decimal,
  credit: Decimal,
): Decimal {
  if (regime === "SIMPLES_ANEXO_IV" && !hybrid) return new Decimal(0);
  const retainedRate = retainedInsideRate(module, regime, hybrid, hybridRetainedRate);
  if (new Decimal(1).minus(retainedRate).lte(0)) throw new Error("TAX_TRANSITION_RETAINED_TAXES_INVALID");
  const issRate = rate(module, "M6_TAX_IN_ISS");
  const outsideRate = rate(module, "M6_TAX_OUT");
  const retainedPrice = before.div(new Decimal(1).minus(retainedRate));
  const grossTransitionTax = before.times(targetRate);
  const otherSimplesTax = regime === "SIMPLES_ANEXO_IV" && hybrid
    ? before.times(hybridRetainedRate)
    : new Decimal(0);
  const issOnTransitionTax = includeInIssBase ? grossTransitionTax.times(issRate) : new Decimal(0);
  const beforeOutside = retainedPrice.plus(otherSimplesTax).plus(grossTransitionTax).minus(credit).plus(issOnTransitionTax);
  return beforeOutside.times(new Decimal(1).plus(outsideRate));
}

function calculateOrUse(input: CalculationInput, result?: CalculationResult): CalculationResult {
  return result ?? new DefaultPcfpCalculator().calculate(input);
}

export function simulateTaxTransition(
  input: CalculationInput,
  options: TaxTransitionOptions = {},
  baseResult?: CalculationResult,
): TaxTransitionProjection {
  const result = calculateOrUse(input, baseResult);
  if (result.status === "INVALID") throw new Error("TAX_TRANSITION_BASE_RESULT_INVALID");
  const regime = options.currentRegime ?? input.taxProfile.type;
  if (regime !== input.taxProfile.type) throw new Error("TAX_TRANSITION_REGIME_MISMATCH");
  const targetRate = new Decimal(options.targetRate ?? DEFAULT_TARGET_RATE);
  const creditableInputShare = new Decimal(options.creditableInputShare ?? 0);
  const effectiveCreditRate = new Decimal(options.effectiveCreditRate ?? 0);
  const hybridRetainedTaxRate = new Decimal(options.hybridRetainedTaxRate ?? 0);
  requireRate(targetRate, "TARGET_RATE");
  requireRate(creditableInputShare, "CREDITABLE_INPUT_SHARE");
  requireRate(effectiveCreditRate, "EFFECTIVE_CREDIT_RATE");
  requireRate(hybridRetainedTaxRate, "HYBRID_RETAINED_RATE");

  const hybridRegime = regime === "SIMPLES_ANEXO_IV" && options.hybridRegime === true;
  const includeInIssBase = options.includeInIssBase ?? false;
  const posts = (result.contracts[0]?.posts ?? []).map((post): TaxTransitionPostResult => {
    const m6 = modulesFor(post, "M6");
    const inputMonthly = directInputsMonthly(post);
    const creditableInputs = inputMonthly.times(creditableInputShare);
    const before = beforeTaxBase(m6);
    const grossTax = before.times(targetRate);
    const credit = regime === "SIMPLES_ANEXO_IV" && !hybridRegime
      ? new Decimal(0)
      : Decimal.min(grossTax, creditableInputs.times(effectiveCreditRate));
    const currentMonthly = new Decimal(post.contractCost);
    const projectedRaw = regime === "SIMPLES_ANEXO_IV" && !hybridRegime
      ? currentMonthly
      : simulatedPostPrice(before, m6, targetRate, includeInIssBase, regime, hybridRegime, hybridRetainedTaxRate, credit);
    const projected = new Decimal(decimalString(projectedRaw));
    const difference = projected.minus(currentMonthly);
    const laborMonthly = directLaborMonthly(post);
    const directTotal = laborMonthly.plus(inputMonthly);
    const annualCurrent = currentMonthly.times(TWELVE);
    const annualSimulated = projected.times(TWELVE);
    const annualDifference = annualSimulated.minus(annualCurrent);
    return {
      postId: post.postId,
      code: post.code,
      employees: decimalString(new Decimal(post.quantity).times(post.coverageFactor)),
      laborMonthly: decimalString(laborMonthly),
      inputsMonthly: decimalString(inputMonthly),
      laborSharePercent: percentage(laborMonthly, directTotal),
      inputsSharePercent: percentage(inputMonthly, directTotal),
      currentMonthly: decimalString(currentMonthly),
      simulatedMonthly: decimalString(projected),
      monthlyDifference: decimalString(difference),
      monthlyChangePercent: changePercentage(difference, currentMonthly),
      currentAnnual: decimalString(annualCurrent),
      simulatedAnnual: decimalString(annualSimulated),
      annualDifference: decimalString(annualDifference),
      annualChangePercent: changePercentage(annualDifference, annualCurrent),
      creditableInputsMonthly: decimalString(creditableInputs),
      effectiveCreditMonthly: decimalString(credit),
    };
  });
  const sum = (select: (post: TaxTransitionPostResult) => string) =>
    posts.reduce((total, post) => total.plus(select(post)), new Decimal(0));
  const currentMonthly = sum((post) => post.currentMonthly);
  const simulatedMonthly = sum((post) => post.simulatedMonthly);
  const monthlyDifference = simulatedMonthly.minus(currentMonthly);
  const currentAnnual = currentMonthly.times(TWELVE);
  const simulatedAnnual = simulatedMonthly.times(TWELVE);
  const annualDifference = simulatedAnnual.minus(currentAnnual);
  const laborMonthly = sum((post) => post.laborMonthly);
  const inputsMonthly = sum((post) => post.inputsMonthly);
  const directTotal = laborMonthly.plus(inputsMonthly);
  const warnings = auditTaxTransition(input, {
    ...options,
    currentRegime: regime,
    hybridRegime,
    targetRate: targetRate.toString(),
    creditableInputShare: creditableInputShare.toString(),
    effectiveCreditRate: effectiveCreditRate.toString(),
    hybridRetainedTaxRate: hybridRetainedTaxRate.toString(),
  });

  return {
    targetRate: targetRate.toString(),
    includeInIssBase,
    currentRegime: regime,
    hybridRegime,
    creditableInputShare: creditableInputShare.toString(),
    effectiveCreditRate: effectiveCreditRate.toString(),
    hybridRetainedTaxRate: hybridRetainedTaxRate.toString(),
    currentMonthlyTotal: decimalString(currentMonthly),
    simulatedMonthlyTotal: decimalString(simulatedMonthly),
    monthlyDifference: decimalString(monthlyDifference),
    monthlyChangePercent: changePercentage(monthlyDifference, currentMonthly),
    currentAnnualTotal: decimalString(currentAnnual),
    simulatedAnnualTotal: decimalString(simulatedAnnual),
    annualDifference: decimalString(annualDifference),
    annualChangePercent: changePercentage(annualDifference, currentAnnual),
    laborMonthlyTotal: decimalString(laborMonthly),
    inputsMonthlyTotal: decimalString(inputsMonthly),
    laborSharePercent: percentage(laborMonthly, directTotal),
    inputsSharePercent: percentage(inputsMonthly, directTotal),
    creditableInputsMonthly: decimalString(sum((post) => post.creditableInputsMonthly)),
    effectiveCreditMonthly: decimalString(sum((post) => post.effectiveCreditMonthly)),
    posts,
    warnings,
  };
}

export const calculateTaxTransition = simulateTaxTransition;
