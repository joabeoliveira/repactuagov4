import { Decimal } from "./decimal.js";
import type { CalculationInput, InputItem, ValidationError } from "./types.js";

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
    if (isNumeric(post.coverageFactor) && new Decimal(post.coverageFactor).isZero()) errors.push({ code: "COVERAGE_FACTOR_INVALID", message: "coverageFactor deve ser maior que zero", path: `${path}.coverageFactor` });
    for (const [itemIndex, item] of (post.inputs ?? []).entries()) {
      validateItem(item, `${path}.inputs[${itemIndex}]`, input, errors, post.id);
    }
  }
  for (const [index, item] of input.globalInputs.entries()) validateItem(item, `globalInputs[${index}]`, input, errors);
  return errors;
}

function validateItem(item: InputItem, path: string, input: CalculationInput, errors: ValidationError[], ownerId?: string) {
  const category = item.category?.toLocaleUpperCase("pt-BR");
  const fields: Array<"quantity" | "unitValue" | "residualValue" | "usefulLifeMonths" | "replacementFrequencyMonths"> = ["quantity", "unitValue"];
  if (category === "EQUIPAMENTOS" || !category || category === "UNIFORMES_EPI") fields.push("usefulLifeMonths");
  if (category === "UNIFORMES" || category === "EPI") {
    if (item.replacementFrequencyMonths !== undefined) fields.push("replacementFrequencyMonths");
    else fields.push("usefulLifeMonths"); // snapshots antigos usavam vida útil como intervalo
  }
  const labels = { quantity: "quantidade", unitValue: "valor unitário", residualValue: "valor residual", usefulLifeMonths: "vida útil", replacementFrequencyMonths: "intervalo de reposição" };
  for (const field of fields) {
    const value = item[field];
    if (!isNumeric(value) || new Decimal(value).isNegative() || (["usefulLifeMonths", "replacementFrequencyMonths"].includes(field) && new Decimal(value).isZero())) {
      const life = field === "usefulLifeMonths" || field === "replacementFrequencyMonths";
      errors.push({ code: "INPUT_VALUE_INVALID", message: `${item.label || "Insumo"}: ${life ? `${labels[field]} deve ser maior que zero` : `${labels[field]} deve ser numérico e não negativo`}.`, path: `${path}.${field}` });
    }
  }
  if (category === "EQUIPAMENTOS" && item.residualValue !== undefined && (!isNumeric(item.residualValue) || new Decimal(item.residualValue).isNegative())) {
    errors.push({ code: "INPUT_VALUE_INVALID", message: `${item.label || "Insumo"}: valor residual deve ser numérico e não negativo.`, path: `${path}.residualValue` });
  }
  const allocation = item.allocation ?? (ownerId || item.postId ? "EMPLOYEE" : "GLOBAL");
  if (!["EMPLOYEE", "POST", "GLOBAL"].includes(allocation)) {
    errors.push({ code: "INPUT_ALLOCATION_INVALID", message: "Modalidade de alocação inválida.", path: `${path}.allocation` });
    return;
  }
  const ids = allocation === "GLOBAL" ? item.eligiblePostIds ?? input.posts.map((post) => post.id) : [ownerId ?? item.postId ?? ""];
  const validIds = ids.length > 0 && new Set(ids).size === ids.length && ids.every((id) => input.posts.some((post) => post.id === id));
  const weight = validIds ? input.posts.filter((post) => ids.includes(post.id)).reduce((sum, post) => {
    if (!isNumeric(post.quantity) || !isNumeric(post.coverageFactor)) return sum;
    return sum.plus(new Decimal(post.quantity).times(post.coverageFactor));
  }, new Decimal(0)) : new Decimal(0);
  if (!validIds || (allocation === "GLOBAL" && weight.lte(0))) {
    errors.push({ code: "INPUT_ALLOCATION_INVALID", message: `${item.label || "Insumo"}: selecione postos válidos${allocation === "GLOBAL" ? " com quantidade de empregados elegíveis maior que zero" : ""}.`, path: `${path}.eligiblePostIds` });
  }
}

function isNumeric(value: unknown): value is string | number {
  if (typeof value !== "string" && typeof value !== "number") return false;
  if (typeof value === "string" && !value.trim()) return false;
  try { return new Decimal(value).isFinite(); } catch { return false; }
}
