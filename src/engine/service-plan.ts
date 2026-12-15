import { Decimal, decimalString } from "./decimal.js";
import { ENGINE_VERSION } from "./calculator.js";
import { calculateModule6 } from "./modules.js";
import { ParameterResolver } from "./parameters.js";
import { auditInput } from "./validation.js";
import type {
  CalculationInput,
  ModuleResult,
  PostInput,
  RubricResult,
  ServiceItemResult,
  ServicePlanInput,
  ServicePlanResult,
  ValidationError,
  Warning,
} from "./types.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isNumeric(value: unknown): boolean {
  if (typeof value !== "string" && typeof value !== "number") return false;
  if (typeof value === "string" && !value.trim()) return false;
  try {
    const parsed = new Decimal(value);
    return parsed.isFinite() && !parsed.isNegative();
  } catch {
    return false;
  }
}

function placeholderPost(): PostInput {
  return {
    id: "sem-demo",
    code: "SEM-DEMO",
    role: "Item de serviço",
    quantity: "1",
    schedule: "PERSONALIZADA",
    coverageFactor: "1",
    salaryBase: "0",
    allowances: { insalubrityRate: "0", dangerRate: "0", nightRate: "0" },
    benefits: { transportFare: "0", transportTripsPerDay: 0, foodAllowance: "0", employeeCoparticipation: "0" },
    replacement: { vacationSubstitute: false, intradaySubstitute: false },
  };
}

/**
 * Regime Sem DEMO (PRD, Passo 2 — modo enxuto): planilha por itens de serviço
 * (descrição, unidade de medida, quantidade mensal e custo direto unitário),
 * sem os módulos 1 a 4 de dedicação exclusiva. O BDI (custos indiretos, lucro
 * e tributos) é aplicado pelo mesmo Módulo 6 do regime DEMO.
 *
 * O custo direto unitário é informado pelo usuário (ex.: composição de hora
 * técnica, materiais por m², valor por chamado). O motor não compõe encargos
 * DEMO nem substitui a pesquisa de preços.
 */
export function calculateServicePlan(input: ServicePlanInput): ServicePlanResult {
  const errors: ValidationError[] = [];
  if (!input.calculationId) errors.push({ code: "CALCULATION_ID_REQUIRED", message: "calculationId é obrigatório" });
  if (!DATE.test(input.referenceDate) || Number.isNaN(Date.parse(input.referenceDate))) {
    errors.push({ code: "REFERENCE_DATE_INVALID", message: "referenceDate deve estar em YYYY-MM-DD", path: "referenceDate" });
  }
  if (!Array.isArray(input.items) || !input.items.length) {
    errors.push({ code: "SERVICE_ITEMS_REQUIRED", message: "Ao menos um item de serviço é obrigatório", path: "items" });
  }
  for (const [index, item] of (input.items ?? []).entries()) {
    for (const [field, value] of [["monthlyQuantity", item.monthlyQuantity], ["directUnitCost", item.directUnitCost]] as const) {
      if (!isNumeric(value)) errors.push({ code: "SERVICE_ITEM_VALUE_INVALID", message: `${field} deve ser numérico e não negativo`, path: `items[${index}].${field}` });
    }
    if (!item.description?.trim()) errors.push({ code: "SERVICE_ITEM_DESCRIPTION_REQUIRED", message: "Descrição do item de serviço é obrigatória", path: `items[${index}].description` });
  }
  if (errors.length) {
    return {
      calculationId: input.calculationId, engineVersion: ENGINE_VERSION, status: "INVALID", items: [],
      directSubtotal: "0.00", totalMonthly: "0.00", modules: [], warnings: [], validationErrors: errors,
    };
  }

  const items: ServiceItemResult[] = input.items.map((item) => ({
    id: item.id, code: item.code, description: item.description, unit: item.unit,
    monthlyQuantity: decimalString(item.monthlyQuantity),
    directUnitCost: decimalString(item.directUnitCost),
    directMonthlyCost: decimalString(new Decimal(item.monthlyQuantity).times(item.directUnitCost)),
  }));
  const directSubtotal = items.reduce((sum, item) => sum.plus(item.directMonthlyCost), new Decimal(0));
  const directModule: ModuleResult = {
    code: "SD",
    label: "Custos diretos dos itens de serviço",
    rubrics: items.map((item, index): RubricResult => ({
      code: `SD_${item.code || item.id || index}`,
      label: item.description,
      module: "SD",
      base: item.monthlyQuantity,
      value: item.directMonthlyCost,
      formula: `quantidade mensal × custo direto unitário (${item.unit || "unidade"})`,
      legalReferences: [],
      parameterIds: [],
    })),
    total: decimalString(directSubtotal),
  };

  const pseudoInput: CalculationInput = {
    calculationId: input.calculationId, referenceDate: input.referenceDate, regime: "SEM_DEMO",
    taxProfile: input.taxProfile, contract: input.contract, parameters: input.parameters, posts: [], globalInputs: [],
  };
  const resolver = new ParameterResolver(pseudoInput);
  const warnings: Warning[] = [...auditInput(pseudoInput)];
  const ctx = { resolver, warnings, postId: "sem-demo" };
  let m6: ModuleResult;
  try {
    m6 = calculateModule6([directModule], placeholderPost(), ctx);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      calculationId: input.calculationId, engineVersion: ENGINE_VERSION, status: "INVALID", items,
      directSubtotal: decimalString(directSubtotal), totalMonthly: "0.00", modules: [directModule], warnings,
      validationErrors: [{ code: message.split(":")[0] ?? "SERVICE_PLAN_ERROR", message }],
    };
  }
  for (const warning of resolver.warnings) {
    if (!warnings.some((item) => item.code === warning.code && item.message === warning.message)) warnings.push(warning);
  }
  return {
    calculationId: input.calculationId,
    engineVersion: ENGINE_VERSION,
    status: warnings.length ? "VALID_WITH_WARNINGS" : "VALID",
    items,
    directSubtotal: decimalString(directSubtotal),
    totalMonthly: m6.total,
    modules: [directModule, m6],
    warnings,
    validationErrors: [],
  };
}
