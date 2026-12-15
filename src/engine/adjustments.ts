import { Decimal, decimalString } from "./decimal.js";
import { DefaultPcfpCalculator } from "./calculator.js";
import type {
  CalculationInput,
  CalculationResult,
  BenefitsInput,
  DecimalString,
  LinkedAccountOptions,
  LinkedAccountPostResult,
  LinkedAccountResult,
  ModuleResult,
  InputItem,
  PostInput,
  RepactuationBenefitsOverride,
  RepactuationOptions,
  RepactuationPostResult,
  RepactuationResult,
  ReadjustmentOptions,
  ReadjustmentPostResult,
  ReadjustmentResult,
  RenewalOptions,
  RenewalProjection,
  RenewalRubricDelta,
  Warning,
} from "./types.js";

const MONTHS_PER_YEAR = new Decimal(12);
const DEFAULT_RESIDUAL_NOTICE_FACTOR = new Decimal("0.10");
const DEFAULT_AMORTIZABLE_CATEGORIES = ["EQUIPAMENTOS", "AMORTIZAVEL", "AMORTIZÁVEL"];

function d(value: Decimal | string | number): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

function calculateOrUse(input: CalculationInput, result?: CalculationResult): CalculationResult {
  return result ?? new DefaultPcfpCalculator().calculate(input);
}

function requireValidResult(result: CalculationResult, operation: string): void {
  if (result.status === "INVALID") throw new Error(`${operation}_BASE_RESULT_INVALID`);
}

function addWarning(warnings: Warning[], warning: Warning): void {
  if (!warnings.some((item) => item.code === warning.code && item.entityId === warning.entityId)) warnings.push(warning);
}

function rubricValue(module: ModuleResult | undefined, code: string): Decimal {
  return d(module?.rubrics.find((item) => item.code === code)?.value ?? "0");
}

function isAmortizable(item: InputItem, categories: string[]): boolean {
  const category = item.category?.trim().toLocaleUpperCase("pt-BR");
  return category !== undefined && categories.includes(category);
}

function renewItem(item: InputItem, options: Required<Pick<RenewalOptions, "zeroAmortizableInputs" | "amortizableInputCategories">>): InputItem {
  if (!options.zeroAmortizableInputs || !isAmortizable(item, options.amortizableInputCategories)) return { ...item };
  return { ...item, quantity: "0" };
}

function renewPost(post: PostInput, options: Required<Pick<RenewalOptions, "zeroAmortizableInputs" | "amortizableInputCategories">>): PostInput {
  return {
    ...post,
    inputs: (post.inputs ?? []).map((item) => renewItem(item, options)),
  };
}

function renewalInput(input: CalculationInput, options: RenewalOptions): { input: CalculationInput; warnings: Warning[] } {
  const factor = d(options.residualIndemnifiedNoticeFactor ?? DEFAULT_RESIDUAL_NOTICE_FACTOR);
  if (factor.isNegative() || factor.gt(1)) throw new Error("RENEWAL_NOTICE_RESIDUAL_FACTOR_INVALID");
  const zeroWorkedNotice = options.zeroWorkedNotice ?? true;
  const zeroWorkedNoticeReflexes = options.zeroWorkedNoticeReflexes ?? true;
  const zeroAmortizableInputs = options.zeroAmortizableInputs ?? true;
  const amortizableInputCategories = (options.amortizableInputCategories ?? DEFAULT_AMORTIZABLE_CATEGORIES)
    .map((category) => category.trim().toLocaleUpperCase("pt-BR"));
  const warnings: Warning[] = [];
  const parameters = input.parameters.map((parameter) => {
    const isWorkedNotice = parameter.code === "AVISO_PREVIO_TRABALHADO";
    const isWorkedNoticeReflex = parameter.code.includes("AVISO_PREVIO_TRABALHADO") && !isWorkedNotice;
    if (zeroWorkedNotice && (isWorkedNotice || (zeroWorkedNoticeReflexes && isWorkedNoticeReflex))) return { ...parameter, value: "0" };
    // Percentuais são frações, não valores monetários; preserva toda a precisão do parâmetro.
    if (parameter.code === "AVISO_PREVIO_INDENIZADO") return { ...parameter, value: d(parameter.value).times(factor).toString() };
    return { ...parameter };
  });
  const renewed: CalculationInput = {
    ...input,
    parameters,
    posts: input.posts.map((post) => renewPost(post, { zeroAmortizableInputs, amortizableInputCategories })),
    globalInputs: input.globalInputs.map((item) => renewItem(item, { zeroAmortizableInputs, amortizableInputCategories })),
  };
  if (zeroWorkedNotice) warnings.push({ code: "RENEWAL_WORKED_NOTICE_ZEROED", severity: "INFO", message: "Aviso prévio trabalhado e reflexos configurados foram zerados na projeção de renovação." });
  if (!factor.eq(1)) warnings.push({ code: "RENEWAL_INDEMNIFIED_NOTICE_RESIDUAL", severity: "INFO", message: `Aviso prévio indenizado projetado com fator residual ${factor.toFixed(2)}.` });
  if (zeroAmortizableInputs) warnings.push({ code: "RENEWAL_AMORTIZABLE_INPUTS_ZEROED", severity: "INFO", message: "Equipamentos e insumos amortizáveis foram zerados na projeção; materiais e uniformes recorrentes foram preservados." });
  return { input: renewed, warnings };
}

function renewalRubrics(base: CalculationResult, renewed: CalculationResult): RenewalRubricDelta[] {
  const baseModules = base.contracts[0]?.modules ?? [];
  const renewedModules = renewed.contracts[0]?.modules ?? [];
  const keys = new Map<string, { module: string; code: string; label: string }>();
  for (const item of [...baseModules, ...renewedModules]) for (const row of item.rubrics) keys.set(`${item.code}:${row.code}`, { module: item.code, code: row.code, label: row.label });
  return [...keys.values()].sort((a, b) => `${a.module}:${a.code}`.localeCompare(`${b.module}:${b.code}`)).map((key) => {
    const baseValue = rubricValue(baseModules.find((item) => item.code === key.module), key.code);
    const renewedValue = rubricValue(renewedModules.find((item) => item.code === key.module), key.code);
    const difference = renewedValue.minus(baseValue);
    return { ...key, baseValue: decimalString(baseValue), renewedValue: decimalString(renewedValue), difference: decimalString(difference), economy: decimalString(baseValue.minus(renewedValue)) };
  });
}

export function projectContractRenewal(input: CalculationInput, options: RenewalOptions = {}, baseResult?: CalculationResult): RenewalProjection {
  const year = options.year ?? 2;
  if (!Number.isInteger(year) || year < 2) throw new Error("RENEWAL_YEAR_INVALID");
  const base = calculateOrUse(input, baseResult);
  requireValidResult(base, "RENEWAL");
  const projected = renewalInput(input, options);
  const renewed = new DefaultPcfpCalculator().calculate(projected.input);
  requireValidResult(renewed, "RENEWAL");
  const baseMonthly = d(base.contracts[0]?.totalMonthly ?? "0");
  const renewedMonthly = d(renewed.contracts[0]?.totalMonthly ?? "0");
  const warnings = [...base.warnings, ...renewed.warnings];
  for (const warning of projected.warnings) addWarning(warnings, warning);
  const monthlyDifference = renewedMonthly.minus(baseMonthly);
  return {
    year,
    baseMonthlyTotal: decimalString(baseMonthly), renewedMonthlyTotal: decimalString(renewedMonthly),
    monthlyDifference: decimalString(monthlyDifference), monthlyEconomy: decimalString(baseMonthly.minus(renewedMonthly)),
    baseAnnualTotal: decimalString(baseMonthly.times(MONTHS_PER_YEAR)), renewedAnnualTotal: decimalString(renewedMonthly.times(MONTHS_PER_YEAR)),
    annualDifference: decimalString(monthlyDifference.times(MONTHS_PER_YEAR)), annualEconomy: decimalString(baseMonthly.minus(renewedMonthly).times(MONTHS_PER_YEAR)),
    rubrics: renewalRubrics(base, renewed), baseResult: base, renewedResult: renewed, renewedInput: projected.input, warnings,
  };
}

export const calculateRenewalProjection = projectContractRenewal;

function effectiveModule22Rate(module22: ModuleResult | undefined): Decimal {
  return (module22?.rubrics ?? []).reduce((sum, row) => sum.plus(row.rate ?? "0"), new Decimal(0));
}

export function calculateLinkedAccountDeposit(input: CalculationInput, sourceResult?: CalculationResult, options: LinkedAccountOptions = {}): LinkedAccountResult {
  const result = calculateOrUse(input, sourceResult);
  requireValidResult(result, "LINKED_ACCOUNT");
  const months = d(options.monthsPerYear ?? 12);
  if (months.lte(0)) throw new Error("LINKED_ACCOUNT_MONTHS_INVALID");
  const warnings = [...result.warnings];
  const posts = (result.contracts[0]?.posts ?? []).map((post) => {
    const module1 = post.modules.find((item) => item.code === "M1");
    const module21 = post.modules.find((item) => item.code === "M2.1");
    const module22 = post.modules.find((item) => item.code === "M2.2");
    const module3 = post.modules.find((item) => item.code === "M3");
    const remuneration = d(module1?.total ?? "0");
    const thirteenthSalary = rubricValue(module21, "M21_THIRTEENTH");
    const vacationPlusThird = rubricValue(module21, "M21_VACATION_THIRD");
    const fgtsTerminationFine = rubricValue(module3, "M3_MULTA_FGTS");
    const rate = effectiveModule22Rate(module22);
    const provisionedBase = thirteenthSalary.plus(vacationPlusThird).plus(fgtsTerminationFine);
    const incidence = thirteenthSalary.plus(vacationPlusThird).times(rate);
    const monthlyPerEmployee = provisionedBase.plus(incidence);
    const employees = d(post.quantity).times(post.coverageFactor);
    if (remuneration.isZero()) addWarning(warnings, { code: "LINKED_ACCOUNT_ZERO_REMUNERATION", severity: "WARNING", message: `Não foi possível apurar remuneração do posto ${post.code}.`, entityId: post.postId });
    return {
      postId: post.postId, code: post.code, employees: decimalString(employees), remuneration: decimalString(remuneration),
      thirteenthSalary: decimalString(thirteenthSalary), vacationPlusThird: decimalString(vacationPlusThird), fgtsTerminationFine: decimalString(fgtsTerminationFine),
      module22EffectiveRate: decimalString(rate), module22Incidence: decimalString(incidence), monthlyRetentionPerEmployee: decimalString(monthlyPerEmployee),
      monthlyRetentionContract: decimalString(monthlyPerEmployee.times(employees)), annualRetentionContract: decimalString(monthlyPerEmployee.times(employees).times(months)),
    } satisfies LinkedAccountPostResult;
  });
  const monthly = posts.reduce((sum, post) => sum.plus(post.monthlyRetentionContract), new Decimal(0));
  return { posts, monthlyRetention: decimalString(monthly), annualRetention: decimalString(monthly.times(months)), warnings, sourceResult: result };
}

export const calculateLinkedAccount = calculateLinkedAccountDeposit;
export const projectRenewal = projectContractRenewal;

function decimalBenefit(value: DecimalString | number | undefined, fallback: DecimalString | number): DecimalString | number {
  return value === undefined ? fallback : decimalString(d(value));
}

function updateBenefits(benefits: BenefitsInput, override?: RepactuationBenefitsOverride): BenefitsInput {
  if (!override) return { ...benefits };
  const transportChanged = override.transportFare !== undefined || override.transportTripsPerDay !== undefined;
  return {
    ...benefits,
    ...(transportChanged ? { transportModes: undefined } : {}),
    transportFare: decimalBenefit(override.transportFare, benefits.transportFare) as string,
    transportTripsPerDay: decimalBenefit(override.transportTripsPerDay, benefits.transportTripsPerDay),
    foodAllowance: decimalBenefit(override.foodAllowance, benefits.foodAllowance) as string,
    employeeCoparticipation: decimalBenefit(override.employeeCoparticipation, benefits.employeeCoparticipation) as string,
  };
}

function indexItems(items: InputItem[], indexForItem: (item: InputItem) => Decimal): InputItem[] {
  return items.map((item) => {
    const index = indexForItem(item);
    return { ...item, unitValue: decimalString(d(item.unitValue).times(new Decimal(1).plus(index))) };
  });
}

function repactuatedInput(input: CalculationInput, options: RepactuationOptions): CalculationInput {
  const globalIndex = d(options.inputIndex ?? 0);
  if (globalIndex.isNegative()) throw new Error("REPACTUATION_INPUT_INDEX_INVALID");
  return {
    ...input,
    posts: input.posts.map((post) => {
      const index = d(options.inputIndexByPost?.[post.id] ?? globalIndex);
      if (index.isNegative()) throw new Error(`REPACTUATION_INPUT_INDEX_INVALID:${post.id}`);
      return {
        ...post,
        salaryBase: options.newSalaryBaseByPost?.[post.id] === undefined ? post.salaryBase : decimalString(d(options.newSalaryBaseByPost[post.id]!)),
        benefits: updateBenefits(post.benefits, options.newBenefitsByPost?.[post.id]),
        inputs: indexItems(post.inputs ?? [], () => index),
      };
    }),
    globalInputs: indexItems(input.globalInputs, (item) => {
      const allocation = item.allocation ?? (item.postId ? "EMPLOYEE" : "GLOBAL");
      if (allocation === "GLOBAL") return globalIndex;
      const postId = item.postId;
      if (!postId) return globalIndex;
      const index = d(options.inputIndexByPost?.[postId] ?? globalIndex);
      if (index.isNegative()) throw new Error(`REPACTUATION_INPUT_INDEX_INVALID:${postId}`);
      return index;
    }),
  };
}

export function calculateRepactuation(input: CalculationInput, options: RepactuationOptions, currentResult?: CalculationResult): RepactuationResult {
  if (!Number.isInteger(options.retroactiveMonths) || options.retroactiveMonths < 0) throw new Error("REPACTUATION_RETROACTIVE_MONTHS_INVALID");
  const current = calculateOrUse(input, currentResult);
  requireValidResult(current, "REPACTUATION");
  const revisedInput = repactuatedInput(input, options);
  const revised = new DefaultPcfpCalculator().calculate(revisedInput);
  requireValidResult(revised, "REPACTUATION");
  const currentContract = current.contracts[0];
  const revisedContract = revised.contracts[0];
  const posts: RepactuationPostResult[] = input.posts.map((post) => {
    const currentPost = currentContract?.posts.find((item) => item.postId === post.id);
    const revisedPost = revisedContract?.posts.find((item) => item.postId === post.id);
    const currentMonthly = d(currentPost?.contractCost ?? "0");
    const revisedMonthly = d(revisedPost?.contractCost ?? "0");
    const difference = revisedMonthly.minus(currentMonthly);
    return { postId: post.id, code: post.code, currentMonthly: decimalString(currentMonthly), revisedMonthly: decimalString(revisedMonthly), monthlyDifference: decimalString(difference), retroactiveDifference: decimalString(difference.times(options.retroactiveMonths)) };
  });
  const currentTotal = d(currentContract?.totalMonthly ?? "0");
  const revisedTotal = d(revisedContract?.totalMonthly ?? "0");
  const difference = revisedTotal.minus(currentTotal);
  return {
    retroactiveMonths: options.retroactiveMonths, currentMonthlyTotal: decimalString(currentTotal), revisedMonthlyTotal: decimalString(revisedTotal), monthlyDifference: decimalString(difference), retroactiveDifference: decimalString(difference.times(options.retroactiveMonths)),
    posts, currentResult: current, revisedResult: revised, revisedInput, warnings: [...current.warnings, ...revised.warnings],
  };
}

/**
 * Applies a user-supplied accumulated index only when the caller explicitly selects
 * the consolidated contract-price base. It does not change payroll inputs or modules.
 */
export function calculateReadjustment(input: CalculationInput, options: ReadjustmentOptions, currentResult?: CalculationResult): ReadjustmentResult {
  const index = d(options.indexRate);
  if (!index.isFinite() || index.lte(-1)) throw new Error("READJUSTMENT_INDEX_RATE_INVALID");
  const retroactiveMonths = options.retroactiveMonths ?? 0;
  if (!Number.isSafeInteger(retroactiveMonths) || retroactiveMonths < 0) throw new Error("READJUSTMENT_RETROACTIVE_MONTHS_INVALID");

  const current = calculateOrUse(input, currentResult);
  requireValidResult(current, "READJUSTMENT");
  const currentTotal = d(current.contracts[0]?.totalMonthly ?? "0");
  const warnings: Warning[] = [...current.warnings];
  const hasSelectedBase = options.base === "CONTRACT_TOTAL";
  const factor = new Decimal(1).plus(index);
  const posts: ReadjustmentPostResult[] = (current.contracts[0]?.posts ?? []).map((post) => {
    const present = d(post.contractCost);
    const adjusted = hasSelectedBase ? present.times(factor) : present;
    const difference = adjusted.minus(present);
    return {
      postId: post.postId,
      code: post.code,
      currentMonthly: decimalString(present),
      adjustedMonthly: decimalString(adjusted),
      monthlyDifference: decimalString(difference),
      retroactiveDifference: decimalString(difference.times(retroactiveMonths)),
    };
  });
  const monthlyDifference = posts.reduce((sum, post) => sum.plus(post.monthlyDifference), new Decimal(0));
  if (!hasSelectedBase) {
    addWarning(warnings, {
      code: "READJUSTMENT_BASE_UNSPECIFIED",
      severity: "WARNING",
      message: "A base do reajuste não foi selecionada; nenhum índice foi aplicado ao preço. Defina e justifique a base contratual antes de interpretar a simulação.",
    });
  } else {
    addWarning(warnings, {
      code: "READJUSTMENT_INDEX_PREMISE",
      severity: "INFO",
      message: "O índice informado foi aplicado ao preço mensal consolidado após o Módulo 6. A simulação não presume elegibilidade, fonte do índice, data-base, interregno ou direito ao reajuste; confira o contrato e os dados do período.",
    });
  }
  return {
    indexRate: index.toString(),
    ...(options.base ? { base: options.base } : {}),
    retroactiveMonths,
    currentMonthlyTotal: decimalString(currentTotal),
    adjustedMonthlyTotal: decimalString(currentTotal.plus(monthlyDifference)),
    monthlyDifference: decimalString(monthlyDifference),
    annualDifference: decimalString(monthlyDifference.times(MONTHS_PER_YEAR)),
    retroactiveDifference: decimalString(monthlyDifference.times(retroactiveMonths)),
    posts,
    currentResult: current,
    warnings,
  };
}

export const calculateRepactuationAndReadjustment = calculateRepactuation;
export const calculateRepricing = calculateRepactuation;
