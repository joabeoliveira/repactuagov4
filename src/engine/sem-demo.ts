import { Decimal, decimalString } from "./decimal.js";
import type { SemDemoCalculationInput, SemDemoCalculationResult, SemDemoServiceItemResult, ValidationError, Warning } from "./types.js";

export const SEM_DEMO_ENGINE_VERSION = "sem-demo-0.1.0";

function parseNonNegative(value: Decimal | string | number, path: string, errors: ValidationError[]): Decimal {
  try {
    const parsed = value instanceof Decimal ? value : new Decimal(value);
    if (!parsed.isFinite() || parsed.isNegative()) errors.push({ code: "SERVICE_ITEM_VALUE_INVALID", message: "Quantidade e preço unitário devem ser não negativos.", path });
    return parsed;
  } catch {
    errors.push({ code: "SERVICE_ITEM_VALUE_INVALID", message: "Quantidade e preço unitário devem ser numéricos.", path });
    return new Decimal(0);
  }
}

/**
 * Minimal deterministic service-unit estimate for contracts without dedicated labor.
 * It totals only the explicit quantity × unit price values; no BDI, labor modules,
 * taxes, or legal rates are inferred.
 */
export function calculateSemDemo(input: SemDemoCalculationInput): SemDemoCalculationResult {
  const errors: ValidationError[] = [];
  if (input.regime !== "SEM_DEMO") errors.push({ code: "SEM_DEMO_REGIME_REQUIRED", message: "Este cálculo requer o regime SEM_DEMO." });
  if (!input.calculationId.trim()) errors.push({ code: "CALCULATION_ID_REQUIRED", message: "calculationId é obrigatório." });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.referenceDate) || Number.isNaN(Date.parse(input.referenceDate))) {
    errors.push({ code: "REFERENCE_DATE_INVALID", message: "referenceDate deve estar em YYYY-MM-DD.", path: "referenceDate" });
  }
  if (!Number.isSafeInteger(input.durationMonths) || input.durationMonths <= 0) errors.push({ code: "DURATION_INVALID", message: "durationMonths deve ser um inteiro maior que zero." });
  if (!input.items.length) errors.push({ code: "SERVICE_ITEMS_REQUIRED", message: "Informe ao menos um item de serviço." });

  const ids = new Set<string>();
  const prepared = input.items.map((item, index) => {
    const path = `items[${index}]`;
    if (!item.id.trim() || ids.has(item.id)) errors.push({ code: "SERVICE_ITEM_ID_INVALID", message: "Cada item precisa de identificador único.", path: `${path}.id` });
    ids.add(item.id);
    if (!item.description.trim()) errors.push({ code: "SERVICE_ITEM_DESCRIPTION_REQUIRED", message: "Informe a descrição do serviço.", path: `${path}.description` });
    if (!item.unit.trim()) errors.push({ code: "SERVICE_ITEM_UNIT_REQUIRED", message: "Informe a unidade de medição.", path: `${path}.unit` });
    return {
      item,
      quantity: parseNonNegative(item.monthlyQuantity, `${path}.monthlyQuantity`, errors),
      unitPrice: parseNonNegative(item.unitPrice, `${path}.unitPrice`, errors),
    };
  });

  if (errors.length) return {
    calculationId: input.calculationId,
    engineVersion: SEM_DEMO_ENGINE_VERSION,
    status: "INVALID",
    items: [],
    directMonthlyTotal: "0.00",
    monthlyTotal: "0.00",
    contractTotal: "0.00",
    warnings: [],
    validationErrors: errors,
  };

  const items: SemDemoServiceItemResult[] = prepared.map(({ item, quantity, unitPrice }) => ({
    id: item.id,
    description: item.description,
    unit: item.unit,
    monthlyQuantity: quantity.toString(),
    unitPrice: decimalString(unitPrice),
    directMonthlyCost: decimalString(quantity.times(unitPrice)),
    ...(item.priceSource?.trim() ? { priceSource: item.priceSource.trim() } : {}),
  }));
  const directTotal = items.reduce((sum, item) => sum.plus(item.directMonthlyCost), new Decimal(0));
  const warnings: Warning[] = [
    {
      code: "SEM_DEMO_DIRECT_COMPOSITION_ONLY",
      severity: "INFO",
      message: "Estimativa orientativa limitada aos itens e preços unitários informados; BDI, tributos e outras parcelas não são calculados neste modo.",
    },
    ...prepared.filter(({ item }) => !item.priceSource?.trim()).map(({ item }) => ({
      code: "SERVICE_ITEM_WITHOUT_PRICE_SOURCE",
      severity: "WARNING" as const,
      message: `O item ${item.description} não informa fonte de preço.`,
      entityId: item.id,
    })),
  ];

  return {
    calculationId: input.calculationId,
    engineVersion: SEM_DEMO_ENGINE_VERSION,
    status: "VALID_WITH_WARNINGS",
    items,
    directMonthlyTotal: decimalString(directTotal),
    monthlyTotal: decimalString(directTotal),
    contractTotal: decimalString(directTotal.times(input.durationMonths)),
    warnings,
    validationErrors: [],
  };
}
