import { Decimal, decimalString } from "./decimal.js";
import { calculateModule1, calculateModule21, calculateModule22, calculateModule23, calculateModule3, calculateModule4, calculateModule5, calculateModule6 } from "./modules.js";
import { ParameterResolver } from "./parameters.js";
import { validateInput } from "./validation.js";
import type { CalculationInput, CalculationResult, ContractResult, ModuleResult, PcfpCalculator, PostResult } from "./types.js";

export const ENGINE_VERSION = "phase-1.0.0";

export class DefaultPcfpCalculator implements PcfpCalculator {
  calculate(input: CalculationInput): CalculationResult {
    const validationErrors = validateInput(input);
    if (validationErrors.length) return { calculationId: input.calculationId, engineVersion: ENGINE_VERSION, parameterSnapshotId: "unresolved", status: "INVALID", contracts: [], warnings: [], validationErrors, calculationTrace: [] };
    const resolver = new ParameterResolver(input); const warnings = resolver.warnings; const posts: PostResult[] = []; const traces = [];
    try {
      for (const post of input.posts) {
        const ctx = { resolver, warnings, postId: post.id }; const m1 = calculateModule1(post, ctx); const m21 = calculateModule21(m1, ctx); const m22 = calculateModule22(m1, m21, post, ctx); const m23 = calculateModule23(post, new Decimal(input.contract.workingDaysPerMonth), ctx); const m3 = calculateModule3(m1, m22, ctx); const m4 = calculateModule4(m1, post, ctx); const m5 = calculateModule5([...(post.inputs ?? []), ...input.globalInputs.filter((item) => !item.postId || item.postId === post.id)], ctx); const m6 = calculateModule6([m1, m21, m22, m23, m3, m4, m5], post, ctx); const modules = [m1, m21, m22, m23, m3, m4, m5, m6]; const employeeCost = new Decimal(m6.total); const costPerPost = employeeCost.times(post.coverageFactor); const contractCost = costPerPost.times(post.quantity); posts.push({ postId: post.id, code: post.code, role: post.role, quantity: decimalString(post.quantity), coverageFactor: decimalString(post.coverageFactor), modules, employeeCost: decimalString(employeeCost), costPerPost: decimalString(costPerPost), contractCost: decimalString(contractCost) }); traces.push({ entityId: post.id, inputSnapshot: { postId: post.id, referenceDate: input.referenceDate }, rubrics: modules.flatMap((item) => item.rubrics) });
      }
    } catch (error) { const message = error instanceof Error ? error.message : String(error); return { calculationId: input.calculationId, engineVersion: ENGINE_VERSION, parameterSnapshotId: resolver.snapshotId(), status: "INVALID", contracts: [], warnings, validationErrors: [{ code: message.split(":")[0] ?? "CALCULATION_ERROR", message }], calculationTrace: traces }; }
    const modules = consolidateModules(posts); const contract: ContractResult = { totalMonthly: decimalString(posts.reduce((sum, post) => sum.plus(post.contractCost), new Decimal(0))), posts, modules }; return { calculationId: input.calculationId, engineVersion: ENGINE_VERSION, parameterSnapshotId: resolver.snapshotId(), status: warnings.length ? "VALID_WITH_WARNINGS" : "VALID", contracts: [contract], warnings, validationErrors: [], calculationTrace: traces };
  }
}

function consolidateModules(posts: PostResult[]): ModuleResult[] {
  const codes = [...new Set(posts.flatMap((post) => post.modules.map((item) => item.code)))];
  return codes.map((code) => {
    const selected = posts.flatMap((post) => {
      const selectedModule = post.modules.find((item) => item.code === code);
      return selectedModule ? [{ post, module: selectedModule }] : [];
    });
    const rubricMap = new Map<string, { label: string; total: Decimal }>();
    let total = new Decimal(0);

    for (const { post, module: selectedModule } of selected) {
      const multiplier = new Decimal(post.quantity).times(post.coverageFactor);
      total = total.plus(new Decimal(selectedModule.total).times(multiplier));
      for (const row of selectedModule.rubrics) {
        const current = rubricMap.get(row.code);
        const rowTotal = new Decimal(row.value).times(multiplier);
        rubricMap.set(row.code, {
          label: current?.label ?? row.label,
          total: (current?.total ?? new Decimal(0)).plus(rowTotal),
        });
      }
    }

    const rubrics = [...rubricMap.entries()].map(([rubricCode, item]) => ({
      code: rubricCode,
      label: item.label,
      module: code,
      base: "0.00",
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
