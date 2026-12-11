import { Decimal } from "./decimal.js";
import type { CalculationInput, ValidationError } from "./types.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateInput(input: CalculationInput): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!input.calculationId) errors.push({ code: "CALCULATION_ID_REQUIRED", message: "calculationId é obrigatório" });
  if (!DATE.test(input.referenceDate) || Number.isNaN(Date.parse(input.referenceDate))) {
    errors.push({ code: "REFERENCE_DATE_INVALID", message: "referenceDate deve estar em YYYY-MM-DD", path: "referenceDate" });
  }
  if (input.regime !== "DEMO") {
    errors.push({ code: "REGIME_NOT_IMPLEMENTED", message: "A Fase 1 implementa apenas o regime DEMO", path: "regime" });
  }
  if (!input.posts.length) errors.push({ code: "POSTS_REQUIRED", message: "Ao menos um posto é obrigatório", path: "posts" });
  if (input.contract.durationMonths <= 0) errors.push({ code: "DURATION_INVALID", message: "durationMonths deve ser maior que zero" });

  for (const [index, post] of input.posts.entries()) {
    const path = `posts[${index}]`;
    for (const [field, value] of [["quantity", post.quantity], ["coverageFactor", post.coverageFactor], ["salaryBase", post.salaryBase]] as const) {
      if (!isNumeric(value) || new Decimal(value).isNegative()) errors.push({ code: "POST_VALUE_INVALID", message: `${field} deve ser numérico e não negativo`, path: `${path}.${field}` });
    }
    if (new Decimal(post.coverageFactor).isZero()) errors.push({ code: "COVERAGE_FACTOR_INVALID", message: "coverageFactor deve ser maior que zero", path: `${path}.coverageFactor` });
  }
  return errors;
}

function isNumeric(value: unknown): value is string | number {
  if (typeof value !== "string" && typeof value !== "number") return false;
  if (typeof value === "string" && !value.trim()) return false;
  try { return new Decimal(value).isFinite(); } catch { return false; }
}
