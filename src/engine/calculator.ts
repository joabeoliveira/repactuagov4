import { Decimal, decimalString } from "./decimal.js";
import { calculateModule1, calculateModule21, calculateModule22, calculateModule23, calculateModule3, calculateModule4, calculateModule5, calculateModule6 } from "./modules.js";
import { ParameterResolver } from "./parameters.js";
import { auditInput, validateInput } from "./validation.js";
import type { CalculationInput, CalculationResult, ContractResult, InputItem, ModuleResult, PcfpCalculator, PostResult, RubricResult, Warning } from "./types.js";

export const ENGINE_VERSION = "phase-1.1.0";

export class DefaultPcfpCalculator implements PcfpCalculator {
  calculate(input: CalculationInput): CalculationResult {
    const validationErrors = validateInput(input);
    if (validationErrors.length) return { calculationId: input.calculationId, engineVersion: ENGINE_VERSION, parameterSnapshotId: "unresolved", status: "INVALID", contracts: [], warnings: [], validationErrors, calculationTrace: [] };
    const resolver = new ParameterResolver(input); const groupResolver = new ParameterResolver(input); const warnings = [...auditInput(input), ...resolver.warnings]; const posts: PostResult[] = []; const traces = [];
    try {
      const allocated = allocateInputs(input, resolver, warnings);
      for (const post of input.posts) {
        const ctx = { resolver, warnings, postId: post.id };
        const m1 = calculateModule1(post, ctx);
        const m21 = calculateModule21(m1, ctx);
        const m22 = calculateModule22(m1, m21, post, ctx);
        const m23 = calculateModule23(post, new Decimal(input.contract.workingDaysPerMonth), ctx);
        const m3 = calculateModule3(m1, m21, ctx);
        const m4 = calculateModule4(m1, post, ctx);
        const baseModules = [m1, m21, m22, m23, m3, m4];
        const groupM5 = allocated.get(post.id)!;
        const employees = new Decimal(post.quantity).times(post.coverageFactor);
        const m5 = scaleModule(groupM5, employees.isZero() ? new Decimal(0) : new Decimal(1).div(employees));
        const m6 = calculateModule6([...baseModules, m5], post, ctx);
        const groupCtx = { resolver: groupResolver, warnings: groupResolver.warnings, postId: post.id };
        const baseline = calculateModule6(baseModules, post, groupCtx);
        const inputPrice = calculateModule6([groupM5], post, groupCtx);
        const baselineCost = new Decimal(baseline.total).times(post.coverageFactor).times(post.quantity);
        const contractCost = baselineCost.plus(inputPrice.total);
        const groupM6 = combineModule6(baseline, inputPrice, employees, contractCost);
        const modules = [...baseModules, m5, m6];
        posts.push({
          postId: post.id, code: post.code, role: post.role,
          quantity: decimalString(post.quantity), coverageFactor: decimalString(post.coverageFactor),
          modules, contractModules: [groupM5, groupM6], employeeCost: m6.total,
          costPerPost: decimalString(new Decimal(post.quantity).isZero() ? new Decimal(m6.total).times(post.coverageFactor) : contractCost.div(post.quantity)),
          contractCost: decimalString(contractCost),
        });
        traces.push({ entityId: post.id, inputSnapshot: { postId: post.id, referenceDate: input.referenceDate, insumos: { locais: post.inputs ?? [], contrato: input.globalInputs }, insumosAlocados: groupM5.rubrics }, rubrics: modules.flatMap((item) => item.rubrics) });
      }
      for (const warning of groupResolver.warnings) addUniqueWarning(warnings, warning);
      deduplicateWarnings(warnings);
    } catch (error) { const message = error instanceof Error ? error.message : String(error); return { calculationId: input.calculationId, engineVersion: ENGINE_VERSION, parameterSnapshotId: resolver.snapshotId(), status: "INVALID", contracts: [], warnings, validationErrors: [{ code: message.split(":")[0] ?? "CALCULATION_ERROR", message }], calculationTrace: traces }; }
    const modules = consolidateModules(posts); const contract: ContractResult = { totalMonthly: decimalString(posts.reduce((sum, post) => sum.plus(post.contractCost), new Decimal(0))), posts, modules }; return { calculationId: input.calculationId, engineVersion: ENGINE_VERSION, parameterSnapshotId: resolver.snapshotId(), status: warnings.length ? "VALID_WITH_WARNINGS" : "VALID", contracts: [contract], warnings, validationErrors: [], calculationTrace: traces };
  }
}

function warningKey(warning: Warning): string {
  return `${warning.code}\u0000${warning.entityId ?? ""}\u0000${warning.message}`;
}

function addUniqueWarning(warnings: Warning[], warning: Warning): void {
  if (!warnings.some((item) => warningKey(item) === warningKey(warning))) warnings.push(warning);
}

function deduplicateWarnings(warnings: Warning[]): void {
  const seen = new Set<string>();
  for (let index = warnings.length - 1; index >= 0; index--) {
    const key = warningKey(warnings[index]!);
    if (seen.has(key)) warnings.splice(index, 1);
    else seen.add(key);
  }
}

function allocateInputs(input: CalculationInput, resolver: ParameterResolver, warnings: Warning[]): Map<string, ModuleResult> {
  const rows = new Map(input.posts.map((post) => [post.id, [] as RubricResult[]]));
  const items: Array<{ item: InputItem; ownerId?: string }> = [
    ...input.posts.flatMap((post) => (post.inputs ?? []).map((item) => ({ item, ownerId: post.id }))),
    ...input.globalInputs.map((item) => ({ item })),
  ];
  for (const { item, ownerId } of items) {
    const allocation = item.allocation ?? (ownerId || item.postId ? "EMPLOYEE" : "GLOBAL");
    const ids = allocation === "GLOBAL" ? item.eligiblePostIds ?? input.posts.map((post) => post.id) : [ownerId ?? item.postId!];
    const selected = input.posts.filter((post) => ids.includes(post.id));
    const itemModule = calculateModule5([item], { resolver, warnings, postId: selected[0]!.id });
    const sourceRow = itemModule.rubrics[0]!;
    const monthly = new Decimal(sourceRow.value);
    if (allocation === "GLOBAL") {
      const weights = selected.map((post) => new Decimal(post.quantity).times(post.coverageFactor));
      const totalWeight = weights.reduce((sum, weight) => sum.plus(weight), new Decimal(0));
      if (totalWeight.lte(0)) throw new Error("GLOBAL_INPUT_WEIGHT_INVALID");
      const portions = weights.map((weight, index) => {
        const exact = monthly.times(weight).div(totalWeight);
        const roundedDown = exact.toDecimalPlaces(2, Decimal.ROUND_DOWN);
        return { index, amount: roundedDown, remainder: exact.minus(roundedDown) };
      });
      const missingCents = monthly.minus(portions.reduce((sum, part) => sum.plus(part.amount), new Decimal(0))).times(100).toNumber();
      const byRemainder = [...portions].sort((a, b) => b.remainder.comparedTo(a.remainder) || a.index - b.index);
      for (let index = 0; index < missingCents; index++) byRemainder[index]!.amount = byRemainder[index]!.amount.plus("0.01");
      for (const part of portions) {
        rows.get(selected[part.index]!.id)!.push({ ...sourceRow, value: decimalString(part.amount), formula: `${sourceRow.formula}; rateio proporcional aos empregados elegíveis, com distribuição de centavos` });
      }
    } else {
      const post = selected[0]!;
      const multiplier = new Decimal(post.quantity).times(allocation === "EMPLOYEE" ? post.coverageFactor : 1);
      rows.get(post.id)!.push({ ...sourceRow, value: decimalString(monthly.times(multiplier)), formula: `${sourceRow.formula}; multiplicado por ${allocation === "EMPLOYEE" ? "empregados" : "postos"}` });
    }
  }
  return new Map([...rows].map(([id, rubrics]) => [id, {
    code: "M5", label: "Insumos", rubrics,
    total: decimalString(rubrics.reduce((sum, row) => sum.plus(row.value), new Decimal(0))),
  }]));
}

function scaleModule(module: ModuleResult, factor: Decimal): ModuleResult {
  const rubrics = module.rubrics.map((row) => ({ ...row, value: decimalString(new Decimal(row.value).times(factor)) }));
  return { ...module, rubrics, total: decimalString(rubrics.reduce((sum, row) => sum.plus(row.value), new Decimal(0))) };
}

function combineModule6(base: ModuleResult, inputs: ModuleResult, employees: Decimal, total: Decimal): ModuleResult {
  const rubrics = base.rubrics.map((row) => {
    const added = inputs.rubrics.find((item) => item.code === row.code);
    const value = row.code === "M6_FINAL_PRICE" ? total : new Decimal(row.value).times(employees).plus(added?.value ?? 0);
    return { ...row, value: decimalString(value), formula: "base do posto consolidada + parcela dos insumos alocados" };
  });
  return { ...base, rubrics, total: decimalString(total) };
}

function consolidateModules(posts: PostResult[]): ModuleResult[] {
  const codes = [...new Set(posts.flatMap((post) => post.modules.map((item) => item.code)))];
  return codes.map((code) => {
    const selected = posts.flatMap((post) => {
      const groupModule = post.contractModules?.find((item) => item.code === code);
      const selectedModule = groupModule ?? post.modules.find((item) => item.code === code);
      return selectedModule ? [{ post, module: selectedModule, consolidated: Boolean(groupModule) }] : [];
    });
    const rubricMap = new Map<string, { label: string; total: Decimal; rate?: string; rateConsistent: boolean }>();
    let total = new Decimal(0);

    for (const { post, module: selectedModule, consolidated } of selected) {
      const multiplier = consolidated ? new Decimal(1) : new Decimal(post.quantity).times(post.coverageFactor);
      total = total.plus(new Decimal(selectedModule.total).times(multiplier));
      for (const row of selectedModule.rubrics) {
        const current = rubricMap.get(row.code);
        const rowTotal = new Decimal(row.value).times(multiplier);
        const rateConsistent = (current?.rateConsistent ?? true) && (current === undefined || current.rate === row.rate);
        rubricMap.set(row.code, {
          label: current?.label ?? row.label,
          total: (current?.total ?? new Decimal(0)).plus(rowTotal),
          ...(rateConsistent && row.rate !== undefined ? { rate: row.rate } : {}),
          rateConsistent,
        });
      }
    }

    const rubrics = [...rubricMap.entries()].map(([rubricCode, item]) => ({
      code: rubricCode,
      label: item.label,
      module: code,
      base: "0.00",
      ...(item.rateConsistent && item.rate !== undefined ? { rate: item.rate } : {}),
      value: decimalString(item.total),
      formula: "consolidação por posto",
      legalReferences: [],
      parameterIds: [],
    }));

    return {
      code,
      label: selected[0]?.module.label ?? code,
      total: decimalString(total),
      rubrics,
    };
  });
}

export function calculate(input: CalculationInput): CalculationResult { return new DefaultPcfpCalculator().calculate(input); }
