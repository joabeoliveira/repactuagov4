import { Decimal } from "./decimal.js";
import type { CalculationInput, InputItem, PostInput, TaxTransitionOptions, ValidationError, Warning } from "./types.js";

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
  if (!input) return warnings;
  const posts = Array.isArray(input.posts) ? input.posts : [];
  const parameters = Array.isArray(input.parameters) ? input.parameters : [];
  const globalInputs = Array.isArray(input.globalInputs) ? input.globalInputs : [];
  const referenceDate = input.referenceDate;
  const profile = input.taxProfile?.type;

  for (const rawPost of posts) {
    if (!rawPost) continue;
    const post = rawPost;
    const allowances = post.allowances;
    if (allowances && isNumeric(allowances.insalubrityRate) && isNumeric(allowances.dangerRate)
      && new Decimal(allowances.insalubrityRate).gt(0) && new Decimal(allowances.dangerRate).gt(0)) {
      warnings.push({
        code: "ADDITIONALS_CUMULATION_REQUIRES_REVIEW",
        severity: "WARNING",
        message: `O posto ${post.code} informa insalubridade e periculosidade simultaneamente; confirme a vedação de cumulação e o adicional aplicável na fonte coletiva/jurídica.`,
        entityId: post.id,
      });
    }
    auditBenefits(post, warnings);
    auditCctReference(post, warnings);
    const inputs = Array.isArray(post.inputs) ? post.inputs : [];
    for (const [itemIndex, item] of inputs.entries()) {
      if (!item) continue;
      auditInputItem(item, `posts[${posts.indexOf(post)}].inputs[${itemIndex}]`, referenceDate, warnings);
    }
  }
  for (const [index, item] of globalInputs.entries()) {
    if (!item) continue;
    auditInputItem(item, `globalInputs[${index}]`, referenceDate, warnings);
  }
  auditContractDays(input.contract, warnings);

  const parametersWithoutUnit: string[] = [];
  for (const [index, parameter] of parameters.entries()) {
    if (!parameter) continue;
    const entityId = typeof parameter.id === "string" && parameter.id ? parameter.id : undefined;
    if (profile) {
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
    const ref = `Parâmetro no índice ${index + 1}`;
    if (!nonEmpty(parameter.unit)) {
      parametersWithoutUnit.push(`${parameter.code} (índice ${index + 1})`);
    }
    if (!nonEmpty(parameter.legalReference)) {
      warnings.push({
        code: "AUDIT_PARAMETER_LEGAL_REFERENCE_MISSING",
        severity: "WARNING",
        message: `${ref} sem fundamento legal informado (legalReference); registre a norma ou o ato de origem do parâmetro.`,
        entityId,
      });
    }
    if (!nonEmpty(parameter.source)) {
      warnings.push({
        code: "AUDIT_PARAMETER_SOURCE_MISSING",
        severity: "WARNING",
        message: `${ref} sem fonte informada (source); identifique o documento ou a tabela de onde vem o valor.`,
        entityId,
      });
    }
    if (!isValidIsoDate(parameter.effectiveFrom)) {
      warnings.push({
        code: "AUDIT_PARAMETER_EFFECTIVE_FROM_MISSING",
        severity: "WARNING",
        message: `${ref} sem vigência inicial (effectiveFrom) válida; informe o início da vigência em AAAA-MM-DD.`,
        entityId,
      });
    } else if (nonEmpty(parameter.effectiveTo)) {
      if (!isValidIsoDate(parameter.effectiveTo)) {
        warnings.push({
          code: "AUDIT_PARAMETER_EFFECTIVE_TO_INVALID",
          severity: "WARNING",
          message: `${ref} com vigência final (effectiveTo) inválida; use o formato AAAA-MM-DD.`,
          entityId,
        });
      } else if (parameter.effectiveTo < parameter.effectiveFrom) {
        warnings.push({
          code: "AUDIT_PARAMETER_VIGENCY_INVERTED",
          severity: "WARNING",
          message: `${ref} com vigência invertida: effectiveTo anterior a effectiveFrom; confira o período cadastrado.`,
          entityId,
        });
      }
    }
  }
  if (parametersWithoutUnit.length > 0) {
    const listed = parametersWithoutUnit.slice(0, 5).join(", ");
    warnings.push({
      code: "AUDIT_PARAMETER_UNIT_MISSING",
      severity: "INFO",
      message: `${parametersWithoutUnit.length} parâmetro(s) sem unidade informada (unit): ${listed}${parametersWithoutUnit.length > 5 ? ", …" : ""}. Confira a unidade do valor cadastrado antes de reutilizar o parâmetro.`,
    });
  }
  return warnings;
}

function auditInputItem(item: InputItem, path: string, referenceDate: string | undefined, warnings: Warning[]) {
  const label = nonEmpty(item.label) ? item.label.trim() : nonEmpty(item.code) ? item.code.trim() : `índice em ${path}`;
  const ref = `${label} (${path})`;
  const quantity = numericOrNull(item.quantity);
  const unitValue = numericOrNull(item.unitValue);
  if (quantity && quantity.isZero()) {
    warnings.push({
      code: "AUDIT_INPUT_QUANTITY_ZERO",
      severity: "INFO",
      message: `Insumo ${ref} com quantidade zerada; confira se o item deve compor o custo.`,
    });
  }
  if (unitValue && unitValue.isZero() && (!quantity || quantity.gt(0))) {
    warnings.push({
      code: "AUDIT_INPUT_ZERO_VALUE",
      severity: "WARNING",
      message: `Insumo ${ref} com valor unitário zerado; confira a fonte do preço aplicável antes de manter o item.`,
    });
  }
  if (!nonEmpty(item.priceSource)) {
    warnings.push({
      code: "INSUMO_WITHOUT_PRICE_SOURCE",
      severity: "WARNING",
      message: `Insumo ${item.label ?? item.id ?? 0} sem fonte de preço.`,
    });
  } else {
    if (!nonEmpty(item.sourceDate)) {
      warnings.push({
        code: "AUDIT_INPUT_SOURCE_DATE_MISSING",
        severity: "INFO",
        message: `Insumo ${ref} sem data indicada pela fonte (sourceDate); se o documento trouxer uma data, registre-a para conferência.`,
      });
    }
    if (!nonEmpty(item.researchedAt)) {
      warnings.push({
        code: "AUDIT_INPUT_RESEARCH_DATE_MISSING",
        severity: "INFO",
        message: `Insumo ${ref} sem data de consulta da fonte (researchedAt); registre quando o preço foi conferido.`,
      });
    }
  }
  if (nonEmpty(item.sourceDate)) {
    if (!isValidIsoDate(item.sourceDate)) {
      warnings.push({
        code: "AUDIT_INPUT_SOURCE_DATE_INVALID",
        severity: "WARNING",
        message: `Insumo ${ref} com data indicada pela fonte inválida (sourceDate); use o formato AAAA-MM-DD.`,
      });
    } else if (isValidIsoDate(referenceDate) && item.sourceDate > referenceDate) {
      warnings.push({
        code: "AUDIT_INPUT_SOURCE_DATE_AFTER_REFERENCE",
        severity: "INFO",
        message: `Insumo ${ref} com data indicada pela fonte posterior à data de referência; confira se a data é adequada ao cenário.`,
      });
    }
  }
  if (nonEmpty(item.researchedAt) && !isValidIsoDate(item.researchedAt)) {
    warnings.push({
      code: "AUDIT_INPUT_RESEARCH_DATE_INVALID",
      severity: "WARNING",
      message: `Insumo ${ref} com data de consulta da fonte inválida (researchedAt); use o formato AAAA-MM-DD.`,
    });
  }
}

function auditBenefits(post: PostInput, warnings: Warning[]) {
  const benefits = post.benefits;
  if (!benefits) return;
  const postRef = `posto ${post.code || post.id || "sem identificação"}`;
  const entityId = typeof post.id === "string" && post.id ? post.id : undefined;
  const fare = numericOrNull(benefits.transportFare);
  const trips = numericOrNull(benefits.transportTripsPerDay);
  if ((trips && (trips.isNegative() || trips.gt(31))) || (fare && fare.gt(0) && !trips)) {
    warnings.push({
      code: "AUDIT_BENEFIT_TRANSPORT_TRIPS_INCOHERENT",
      severity: "WARNING",
      message: `${postRef}: transportTripsPerDay fora do intervalo esperado (até 31 viagens por dia); confira a quantidade de deslocamentos usada no vale-transporte.`,
      entityId,
    });
  }
  if (fare && fare.gt(0) && !nonEmpty(benefits.transportRoute)) {
    warnings.push({
      code: "AUDIT_BENEFIT_TRANSPORT_ROUTE_MISSING",
      severity: "INFO",
      message: `${postRef}: vale-transporte informado sem trajeto (transportRoute); registre o trajeto usado para conferir tarifa e deslocamentos.`,
      entityId,
    });
  }
  const food = numericOrNull(benefits.foodAllowance);
  const other = Array.isArray(benefits.other) ? benefits.other : [];
  const hasOtherWithValue = other.some((entry) => entry && Boolean(numericOrNull(entry.value)?.gt(0)));
  if (((food && food.gt(0)) || hasOtherWithValue) && !nonEmpty(benefits.agreementReference)) {
    warnings.push({
      code: "AUDIT_BENEFIT_AGREEMENT_REFERENCE_MISSING",
      severity: "INFO",
      message: `${postRef}: benefício de alimentação ou adicional sem referência coletiva (agreementReference); indique a CCT, o acordo ou o documento aplicável.`,
      entityId,
    });
  }
  for (const [index, entry] of other.entries()) {
    if (!entry) continue;
    const value = numericOrNull(entry.value);
    if (!value || value.lte(0)) {
      const entryLabel = nonEmpty(entry.label) ? entry.label.trim() : nonEmpty(entry.code) ? entry.code.trim() : `índice ${index + 1}`;
      warnings.push({
        code: "AUDIT_BENEFIT_WITHOUT_VALUE",
        severity: "WARNING",
        message: `${postRef}: benefício adicional ${entryLabel} (other[${index}]) sem valor positivo; confira o valor aplicável ou remova o item.`,
        entityId,
      });
    }
  }
}

function auditCctReference(post: PostInput, warnings: Warning[]) {
  if (nonEmpty(post.cctId)) return;
  const entityId = typeof post.id === "string" && post.id ? post.id : undefined;
  warnings.push({
    code: "AUDIT_CCT_REFERENCE_MISSING",
    severity: "INFO",
    message: `O posto ${post.code || post.id || "sem identificação"} não informa CCT ou acordo coletivo vinculado (cctId); se houver instrumento coletivo aplicável à categoria, registre a referência para conferência.`,
    entityId,
  });
}

function auditContractDays(contract: CalculationInput["contract"] | undefined, warnings: Warning[]) {
  if (!contract) return;
  const raw = contract.workingDaysPerMonth;
  const days = numericOrNull(raw);
  if (raw !== undefined && raw !== null && (!days || days.lte(0) || days.gt(31))) {
    warnings.push({
      code: "AUDIT_CONTRACT_WORKING_DAYS_INCOHERENT",
      severity: "WARNING",
      message: "contract.workingDaysPerMonth deve ser numérico e ficar entre 1 e 31 dias por mês; confira os dias trabalhados usados no vale-transporte.",
    });
  }
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function numericOrNull(value: unknown): Decimal | null {
  if (!isNumeric(value)) return null;
  try {
    const parsed = new Decimal(value);
    return parsed.isFinite() ? parsed : null;
  } catch {
    return null;
  }
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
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
