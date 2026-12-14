import { Decimal } from "./decimal.js";
import type { CalculationInput, InputItem, TaxTransitionOptions, ValidationError, Warning } from "./types.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateInput(input: CalculationInput): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!input.calculationId) errors.push({ code: "CALCULATION_ID_REQUIRED", message: "calculationId é obrigatório" });
  if (!DATE.test(input.referenceDate) || Number.isNaN(Date.parse(input.referenceDate))) {
    errors.push({ code: "REFERENCE_DATE_INVALID", message: "referenceDate deve estar em YYYY-MM-DD", path: "referenceDate" });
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

/** Compliance-oriented findings that should not block a calculation. */
export function auditInput(input: CalculationInput): Warning[] {
  const warnings: Warning[] = [];
  for (const post of input.posts) {
    if (isNumeric(post.allowances.insalubrityRate) && isNumeric(post.allowances.dangerRate)
      && new Decimal(post.allowances.insalubrityRate).gt(0) && new Decimal(post.allowances.dangerRate).gt(0)) {
      warnings.push({
        code: "ADDITIONALS_CUMULATION_REQUIRES_REVIEW",
        severity: "WARNING",
        message: `O posto ${post.code} informa insalubridade e periculosidade simultaneamente; confirme a vedação de cumulação e o adicional aplicável na fonte coletiva/jurídica.`,
        entityId: post.id,
      });
    }
  }
  for (const parameter of input.parameters) {
    const profile = input.taxProfile.type;
    const appliedCodes = profile === "SIMPLES_ANEXO_IV"
      ? new Set(["ISS", "DAS"])
      : profile === "DESONERADO_CPRB"
        ? new Set(["ISS", "PIS", "COFINS", "CPRB"])
        : new Set(["ISS", "PIS", "COFINS"]);
    if (isNumeric(parameter.value) && new Decimal(parameter.value).gt(0)
      && (["IRPJ", "CSLL"].includes(parameter.code) || ["DAS", "CPRB", "PIS", "COFINS"].includes(parameter.code) && !appliedCodes.has(parameter.code))) {
      warnings.push({
        code: "TAX_PROFILE_PARAMETER_MISMATCH",
        severity: "WARNING",
        message: `O parâmetro ${parameter.code} não é aplicado pelo perfil ${profile}; confirme se o tributo é devido e evite sua inclusão indevida.`,
        justification: "O motor aplica somente os tributos compatíveis com o perfil tributário no Módulo 6.",
      });
    }
  }
  return warnings;
}

/** Non-blocking findings for an estimated CBS/IBS transition scenario. */
export function auditTaxTransition(input: CalculationInput, options: TaxTransitionOptions): Warning[] {
  const regime = options.currentRegime ?? input.taxProfile.type;
  const hybrid = regime === "SIMPLES_ANEXO_IV" && options.hybridRegime === true;
  const eligibleShare = new Decimal(options.creditableInputShare ?? 0);
  const effectiveCreditRate = new Decimal(options.effectiveCreditRate ?? 0);
  const warnings: Warning[] = [];

  if (regime === "SIMPLES_ANEXO_IV" && !hybrid) {
    warnings.push({
      code: "TAX_TRANSITION_SIMPLES_NO_LOAD_CHANGE",
      severity: "INFO",
      message: "No cenário Simples Nacional sem opção híbrida, esta simulação mantém a carga calculada pelo perfil atual; confira a apuração e o período aplicáveis.",
      justification: "A inclusão de CBS/IBS no regime simplificado não implica, por si só, alteração automática do preço ou direito a reequilíbrio.",
    });
  }
  if (hybrid) {
    warnings.push({
      code: "TAX_TRANSITION_HYBRID_VOLUNTARY_OPTION",
      severity: "WARNING",
      message: "A opção voluntária pelo Simples híbrido altera a forma de apuração de CBS/IBS. A variação decorrente exclusivamente dessa escolha empresarial não deve gerar reequilíbrio automático em desfavor da Administração.",
      justification: "A simulação é orientativa. Considere o contrato, a carga efetiva comprovada e o entendimento do Acórdão TCU 3.290/2026-Plenário.",
    });
    if (new Decimal(options.hybridRetainedTaxRate ?? 0).isZero()) {
      warnings.push({
        code: "TAX_TRANSITION_HYBRID_RETAINED_LOAD_UNSPECIFIED",
        severity: "WARNING",
        message: "Informe ou confira a carga efetiva dos demais tributos do Simples mantidos no cenário híbrido; o padrão zero é apenas uma premissa orientativa.",
      });
    }
  }

  warnings.push({
    code: "TAX_TRANSITION_EFFECTIVE_LOAD_REQUIRES_EVIDENCE",
    severity: "WARNING",
    message: "Confira a carga tributária efetiva antes de usar a variação simulada; alíquotas nominais e estimativas não substituem documentos fiscais e apuração do contratado.",
  });
  if (eligibleShare.gt(0) || effectiveCreditRate.gt(0)) {
    warnings.push({
      code: "TAX_TRANSITION_INPUT_CREDITS_REQUIRE_EVIDENCE",
      severity: "WARNING",
      message: "Créditos de insumos foram estimados pelos percentuais informados. Confirme elegibilidade, documentação fiscal idônea e extinção do débito antes de considerar o crédito.",
      justification: "A simulação não classifica itens nem reconhece créditos tributários automaticamente.",
    });
  }
  return warnings;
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
  const totalWeight = validIds ? input.posts.filter((post) => ids.includes(post.id)).reduce((sum, post) => {
    if (!isNumeric(post.quantity) || !isNumeric(post.coverageFactor)) return sum;
    return sum.plus(new Decimal(post.quantity).times(post.coverageFactor));
  }, new Decimal(0)) : new Decimal(0);
  if (!validIds || (allocation === "GLOBAL" && totalWeight.lte(0))) {
    errors.push({ code: "INPUT_ALLOCATION_INVALID", message: `${item.label || "Insumo"}: selecione postos válidos${allocation === "GLOBAL" ? " com quantidade de empregados elegíveis maior que zero" : ""}.`, path: `${path}.eligiblePostIds` });
  }
}

function isNumeric(value: unknown): value is string | number {
  if (typeof value !== "string" && typeof value !== "number") return false;
  if (typeof value === "string" && !value.trim()) return false;
  try { return new Decimal(value).isFinite(); } catch { return false; }
}
