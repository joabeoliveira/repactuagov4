import { Decimal, decimalString, money, nonNegative } from "./decimal.js";
import type { DecimalValue } from "./decimal.js";
import { calculate } from "./calculator.js";
import type {
  CalculationInput,
  CalculationResult,
  DecimalString,
  ModuleResult,
  PostInput,
  Warning,
} from "./types.js";

const MONTHS_PER_YEAR = new Decimal(12);
const DEFAULT_WORKING_DAYS = new Decimal(22);
const LIMIT_SERVICOS_COMPRAS = new Decimal(25);
const LIMIT_REFORMA = new Decimal(50);

export type AmendmentContractType = "SERVICOS_COMPRAS" | "REFORMA";

export interface AmendmentOptions {
  contractType: AmendmentContractType;
  quantityDeltaByPost: Record<string, string>;
  newPosts?: PostInput[];
  justification?: string;
}

export interface AmendmentPostComparison {
  postId: string;
  code: string;
  role: string;
  isNew: boolean;
  currentQuantity: DecimalString;
  quantityDelta: DecimalString;
  newQuantity: DecimalString;
  currentMonthly: DecimalString;
  amendedMonthly: DecimalString;
  monthlyDifference: DecimalString;
}

export interface AmendmentResult {
  contractType: AmendmentContractType;
  baseMonthlyTotal: DecimalString;
  amendedMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  annualDifference: DecimalString;
  additionTotal: DecimalString;
  additionPercent: DecimalString;
  suppressionTotal: DecimalString;
  suppressionPercent: DecimalString;
  legalLimitPercent: DecimalString;
  withinLegalLimit: boolean;
  justification: string;
  posts: AmendmentPostComparison[];
  baseResult: CalculationResult;
  amendedResult: CalculationResult;
  amendedInput: CalculationInput;
  warnings: Warning[];
}

export interface ImrBand {
  minScore: number;
  glosaPercent: DecimalString;
  label: string;
}

export const DEFAULT_IMR_BANDS: ReadonlyArray<ImrBand> = [
  { minScore: 90, glosaPercent: "0.00", label: "Faixa plena (sem glosa)" },
  { minScore: 80, glosaPercent: "2.00", label: "Ajuste leve" },
  { minScore: 70, glosaPercent: "5.00", label: "Ajuste moderado" },
  { minScore: 0, glosaPercent: "10.00", label: "Ajuste severo" },
];

export interface MeasurementOptions {
  competence: string;
  absencesByPost: Record<string, number>;
  imrScore: number;
  imrBands?: ImrBand[];
}

export interface MeasurementPostResult {
  postId: string;
  code: string;
  role: string;
  quantity: DecimalString;
  contractedMonthly: DecimalString;
  costPerPost: DecimalString;
  dailyRatePerPost: DecimalString;
  absenceDays: number;
  absenceDiscount: DecimalString;
  subtotalAfterAbsences: DecimalString;
  imrGlosaValue: DecimalString;
  netInvoicePost: DecimalString;
}

export interface MeasurementResult {
  competence: string;
  workingDaysPerMonth: DecimalString;
  imrScore: number;
  appliedBand: ImrBand;
  imrGlosaPercent: DecimalString;
  contractedMonthlyTotal: DecimalString;
  totalAbsenceDiscount: DecimalString;
  subtotalAfterAbsences: DecimalString;
  imrGlosaTotal: DecimalString;
  netInvoiceTotal: DecimalString;
  posts: MeasurementPostResult[];
  warnings: Warning[];
}

export interface FactGeneratorEventsBreakdown {
  thirteenthAndVacation: DecimalString;
  module22OnEvents: DecimalString;
  terminationProvisions: DecimalString;
  absenceReplacement: DecimalString;
  proportionalM6: DecimalString;
}

export interface FactGeneratorPostResult {
  postId: string;
  code: string;
  role: string;
  employees: DecimalString;
  totalMonthly: DecimalString;
  fixedMonthly: DecimalString;
  variableMonthly: DecimalString;
  linkedAccountMonthly: DecimalString;
  eventsBreakdown: FactGeneratorEventsBreakdown;
  fixedAnnual: DecimalString;
  variableAnnual: DecimalString;
}

export interface FactGeneratorResult {
  totalMonthly: DecimalString;
  totalAnnual: DecimalString;
  fixedMonthlyTotal: DecimalString;
  fixedAnnualTotal: DecimalString;
  variableMonthlyTotal: DecimalString;
  variableAnnualTotal: DecimalString;
  variableSharePercent: DecimalString;
  linkedAccountMonthlyTotal: DecimalString;
  linkedAccountAnnualTotal: DecimalString;
  maxAnnualCashFlowSavings: DecimalString;
  posts: FactGeneratorPostResult[];
  warnings: Warning[];
}

function safeDecimal(value: DecimalValue | undefined, fallback = "0"): Decimal {
  if (value === undefined || value === null) return new Decimal(fallback);
  if (value instanceof Decimal) return value.isFinite() ? value : new Decimal(fallback);
  const raw = String(value).trim().replace(",", ".");
  if (!raw) return new Decimal(fallback);
  try {
    const parsed = new Decimal(raw);
    return parsed.isFinite() ? parsed : new Decimal(fallback);
  } catch {
    return new Decimal(fallback);
  }
}

function addUniqueWarning(warnings: Warning[], warning: Warning): void {
  if (!warnings.some((item) => item.code === warning.code && item.entityId === warning.entityId)) {
    warnings.push(warning);
  }
}

function calculateOrUse(input: CalculationInput, baseResult?: CalculationResult): CalculationResult {
  return baseResult ?? calculate(input);
}

function requireValidResult(result: CalculationResult, operation: string): void {
  if (result.status === "INVALID") {
    throw new Error(`${operation}_BASE_RESULT_INVALID`);
  }
}

function rubricValue(module: ModuleResult | undefined, code: string): Decimal {
  return safeDecimal(module?.rubrics.find((item) => item.code === code)?.value ?? "0");
}

function effectiveModule22Rate(module22: ModuleResult | undefined): Decimal {
  return (module22?.rubrics ?? []).reduce((sum, row) => sum.plus(safeDecimal(row.rate ?? "0")), new Decimal(0));
}

function clonePost(post: PostInput, quantity: DecimalString): PostInput {
  return {
    ...post,
    quantity,
    allowances: {
      ...post.allowances,
      ...(post.allowances.other ? { other: post.allowances.other.map((item) => ({ ...item })) } : {}),
    },
    benefits: {
      ...post.benefits,
      ...(post.benefits.other ? { other: post.benefits.other.map((item) => ({ ...item })) } : {}),
    },
    replacement: { ...post.replacement },
    ...(post.inputs ? { inputs: post.inputs.map((item) => ({ ...item })) } : {}),
  };
}

/**
 * RF08 — Alterações Contratuais (Termos Aditivos).
 * Aplica deltas de quantidade por posto e eventuais novos postos, apurando separadamente
 * acréscimo acumulado e supressão acumulada (sem compensação indevida — jurisprudência TCU)
 * frente ao limite legal do art. 125 da Lei nº 14.133/2021 (25% Serviços/Compras; 50% Reforma).
 */
export function calculateAmendment(
  input: CalculationInput,
  options: AmendmentOptions,
  baseResult?: CalculationResult,
): AmendmentResult {
  const base = calculateOrUse(input, baseResult);
  requireValidResult(base, "AMENDMENT");

  const legalLimit = options.contractType === "REFORMA" ? LIMIT_REFORMA : LIMIT_SERVICOS_COMPRAS;
  const warnings: Warning[] = [];
  const justification = (options.justification ?? "").trim();

  const amendedExistingPosts: PostInput[] = input.posts.map((post) => {
    const currentQty = safeDecimal(post.quantity);
    const delta = safeDecimal(options.quantityDeltaByPost[post.id] ?? "0");
    const rawNewQty = currentQty.plus(delta);
    let finalQty = rawNewQty;
    if (rawNewQty.isNegative()) {
      finalQty = new Decimal(0);
      addUniqueWarning(warnings, {
        code: "AMENDMENT_NEGATIVE_QUANTITY_CLAMPED",
        severity: "WARNING",
        entityId: post.id,
        message: `O ajuste informado para o posto ${post.code} resultaria em quantidade negativa; a nova quantidade foi limitada a 0.`,
      });
    }
    return clonePost(post, finalQty.toString());
  });

  const existingIds = new Set(input.posts.map((post) => post.id));
  const addedNewPosts: PostInput[] = (options.newPosts ?? [])
    .filter((post) => !existingIds.has(post.id))
    .map((post) => {
      const qty = nonNegative(safeDecimal(post.quantity));
      return clonePost(post, qty.toString());
    });

  const allAmendedPosts = [...amendedExistingPosts, ...addedNewPosts];
  const totalAmendedEmployees = allAmendedPosts.reduce(
    (sum, post) => sum.plus(safeDecimal(post.quantity).times(safeDecimal(post.coverageFactor))),
    new Decimal(0),
  );

  // Evita falha de rateio de insumos globais quando todos os postos forem suprimidos a zero.
  const filteredGlobalInputs = totalAmendedEmployees.lte(0)
    ? input.globalInputs.filter((item) => {
        const allocation = item.allocation ?? (item.postId ? "EMPLOYEE" : "GLOBAL");
        return allocation !== "GLOBAL";
      })
    : input.globalInputs.map((item) => ({ ...item }));

  if (totalAmendedEmployees.lte(0)) {
    addUniqueWarning(warnings, {
      code: "AMENDMENT_ALL_POSTS_ZEROED",
      severity: "WARNING",
      message:
        "Todos os postos ficaram com quantidade zerada na simulação; insumos globais rateáveis foram desconsiderados no cenário simulado.",
    });
  }

  const amendedInput: CalculationInput = {
    ...input,
    posts: allAmendedPosts,
    globalInputs: filteredGlobalInputs,
  };

  const amended = calculate(amendedInput);
  requireValidResult(amended, "AMENDMENT");

  const basePosts = base.contracts[0]?.posts ?? [];
  const amendedPosts = amended.contracts[0]?.posts ?? [];

  let additionTotal = new Decimal(0);
  let suppressionTotal = new Decimal(0);

  const posts: AmendmentPostComparison[] = allAmendedPosts.map((post) => {
    const isNew = !existingIds.has(post.id);
    const basePost = basePosts.find((item) => item.postId === post.id);
    const amendedPost = amendedPosts.find((item) => item.postId === post.id);

    const currentQuantity = isNew ? new Decimal(0) : safeDecimal(basePost?.quantity ?? post.quantity);
    const newQuantity = safeDecimal(amendedPost?.quantity ?? post.quantity);
    const quantityDelta = newQuantity.minus(currentQuantity);

    const currentMonthly = isNew ? new Decimal(0) : safeDecimal(basePost?.contractCost ?? "0");
    const amendedMonthly = safeDecimal(amendedPost?.contractCost ?? "0");
    const monthlyDifference = amendedMonthly.minus(currentMonthly);

    if (monthlyDifference.gt(0)) {
      additionTotal = additionTotal.plus(monthlyDifference);
    } else if (monthlyDifference.lt(0)) {
      suppressionTotal = suppressionTotal.plus(monthlyDifference.abs());
    }

    return {
      postId: post.id,
      code: post.code,
      role: post.role,
      isNew,
      currentQuantity: decimalString(currentQuantity),
      quantityDelta: decimalString(quantityDelta),
      newQuantity: decimalString(newQuantity),
      currentMonthly: decimalString(currentMonthly),
      amendedMonthly: decimalString(amendedMonthly),
      monthlyDifference: decimalString(monthlyDifference),
    };
  });

  const baseMonthlyTotal = safeDecimal(base.contracts[0]?.totalMonthly ?? "0");
  const amendedMonthlyTotal = safeDecimal(amended.contracts[0]?.totalMonthly ?? "0");
  const monthlyDifference = amendedMonthlyTotal.minus(baseMonthlyTotal);
  const annualDifference = monthlyDifference.times(MONTHS_PER_YEAR);

  const additionPercent = baseMonthlyTotal.gt(0)
    ? money(additionTotal.div(baseMonthlyTotal).times(100))
    : new Decimal(0);
  const suppressionPercent = baseMonthlyTotal.gt(0)
    ? money(suppressionTotal.div(baseMonthlyTotal).times(100))
    : new Decimal(0);

  const withinLegalLimit = additionPercent.lte(legalLimit) && suppressionPercent.lte(legalLimit);

  if (additionPercent.gt(legalLimit)) {
    addUniqueWarning(warnings, {
      code: "AMENDMENT_ADDITION_EXCEEDS_LIMIT",
      severity: "WARNING",
      message: `O acréscimo acumulado (${decimalString(additionPercent)}%) supera o limite legal de ${decimalString(legalLimit)}% previsto no art. 125 da Lei nº 14.133/2021 (apurado sem compensação com supressões).`,
    });
  }

  if (suppressionPercent.gt(legalLimit)) {
    addUniqueWarning(warnings, {
      code: "AMENDMENT_SUPPRESSION_EXCEEDS_LIMIT",
      severity: "WARNING",
      message: `A supressão acumulada (${decimalString(suppressionPercent)}%) supera o limite unilateral de ${decimalString(legalLimit)}% do art. 125 da Lei nº 14.133/2021; supressões acima desse patamar dependem de acordo consensual entre as partes.`,
    });
  }

  if (additionTotal.gt(0) && suppressionTotal.gt(0)) {
    addUniqueWarning(warnings, {
      code: "AMENDMENT_NO_COMPENSATION_RULE",
      severity: "INFO",
      message:
        "Acréscimos e supressões foram apurados separadamente, sem compensação entre si, conforme jurisprudência consolidada do TCU.",
    });
  }

  if (!justification) {
    addUniqueWarning(warnings, {
      code: "AMENDMENT_JUSTIFICATION_MISSING",
      severity: "INFO",
      message:
        "Registre uma justificativa técnica e administrativa para o termo aditivo antes de formalizar a alteração no processo.",
    });
  }

  return {
    contractType: options.contractType,
    baseMonthlyTotal: decimalString(baseMonthlyTotal),
    amendedMonthlyTotal: decimalString(amendedMonthlyTotal),
    monthlyDifference: decimalString(monthlyDifference),
    annualDifference: decimalString(annualDifference),
    additionTotal: decimalString(additionTotal),
    additionPercent: decimalString(additionPercent),
    suppressionTotal: decimalString(suppressionTotal),
    suppressionPercent: decimalString(suppressionPercent),
    legalLimitPercent: decimalString(legalLimit),
    withinLegalLimit,
    justification,
    posts,
    baseResult: base,
    amendedResult: amended,
    amendedInput,
    warnings,
  };
}

/**
 * RF06 — Medição Mensal, IMR e Glosas.
 * Calcula o desconto proporcional por faltas sem reposição e a glosa do IMR por faixa
 * sobre o subtotal apurado, retornando o valor líquido a faturar por posto e no contrato.
 */
export function calculateMonthlyMeasurement(
  input: CalculationInput,
  options: MeasurementOptions,
  baseResult?: CalculationResult,
): MeasurementResult {
  const base = calculateOrUse(input, baseResult);
  requireValidResult(base, "MEASUREMENT");

  const warnings: Warning[] = [];
  const competence = (options.competence ?? "").trim();

  if (!/^\d{4}-\d{2}$/.test(competence)) {
    addUniqueWarning(warnings, {
      code: "MEASUREMENT_COMPETENCE_FORMAT",
      severity: "INFO",
      message: "Informe a competência no formato AAAA-MM para vincular a medição ao mês de referência.",
    });
  }

  let workingDays = safeDecimal(input.contract.workingDaysPerMonth);
  if (workingDays.lte(0)) {
    workingDays = DEFAULT_WORKING_DAYS;
    addUniqueWarning(warnings, {
      code: "MEASUREMENT_WORKING_DAYS_FALLBACK",
      severity: "WARNING",
      message: "Dias úteis por mês não informados ou inválidos; adotado o padrão orientativo de 22 dias.",
    });
  }

  const rawScore = Number.isFinite(options.imrScore) ? options.imrScore : 100;
  let imrScore = rawScore;
  if (rawScore < 0 || rawScore > 100) {
    imrScore = Math.max(0, Math.min(100, rawScore));
    addUniqueWarning(warnings, {
      code: "MEASUREMENT_IMR_OUT_OF_RANGE",
      severity: "WARNING",
      message: `Pontuação do IMR (${rawScore}) ajustada para o intervalo válido de 0 a 100 pontos.`,
    });
  }

  const bandsSource = options.imrBands && options.imrBands.length > 0 ? options.imrBands : DEFAULT_IMR_BANDS;
  const sortedBands = [...bandsSource].sort((a, b) => b.minScore - a.minScore);
  const appliedBand: ImrBand =
    sortedBands.find((band) => imrScore >= band.minScore) ??
    sortedBands[sortedBands.length - 1] ?? {
      minScore: 0,
      glosaPercent: "10.00",
      label: "Ajuste severo",
    };

  const imrGlosaPercent = nonNegative(safeDecimal(appliedBand.glosaPercent));
  const imrGlosaRate = imrGlosaPercent.div(100);

  const contractPosts = base.contracts[0]?.posts ?? [];

  let contractedMonthlyTotal = new Decimal(0);
  let totalAbsenceDiscount = new Decimal(0);
  let subtotalAfterAbsencesTotal = new Decimal(0);
  let imrGlosaTotal = new Decimal(0);
  let netInvoiceTotal = new Decimal(0);

  const posts: MeasurementPostResult[] = contractPosts.map((post) => {
    const contractedMonthly = money(safeDecimal(post.contractCost));
    const costPerPost = money(safeDecimal(post.costPerPost));
    const dailyRatePerPost = costPerPost.div(workingDays);

    const rawAbsences = options.absencesByPost[post.postId] ?? 0;
    const absenceDays = Number.isFinite(rawAbsences) && rawAbsences > 0 ? rawAbsences : 0;

    const rawDiscount = dailyRatePerPost.times(absenceDays);
    let cappedDiscount = rawDiscount;
    if (rawDiscount.gt(contractedMonthly)) {
      cappedDiscount = contractedMonthly;
      addUniqueWarning(warnings, {
        code: "MEASUREMENT_ABSENCE_EXCEEDS_POST_COST",
        severity: "WARNING",
        entityId: post.postId,
        message: `O desconto por faltas no posto ${post.code} superou o valor mensal contratado e foi limitado a 100% do valor do posto.`,
      });
    }

    const absenceDiscount = money(cappedDiscount);
    const subtotalAfterAbsences = money(nonNegative(contractedMonthly.minus(absenceDiscount)));
    const imrGlosaValue = money(subtotalAfterAbsences.times(imrGlosaRate));
    const netInvoicePost = money(nonNegative(subtotalAfterAbsences.minus(imrGlosaValue)));

    contractedMonthlyTotal = contractedMonthlyTotal.plus(contractedMonthly);
    totalAbsenceDiscount = totalAbsenceDiscount.plus(absenceDiscount);
    subtotalAfterAbsencesTotal = subtotalAfterAbsencesTotal.plus(subtotalAfterAbsences);
    imrGlosaTotal = imrGlosaTotal.plus(imrGlosaValue);
    netInvoiceTotal = netInvoiceTotal.plus(netInvoicePost);

    return {
      postId: post.postId,
      code: post.code,
      role: post.role,
      quantity: post.quantity,
      contractedMonthly: decimalString(contractedMonthly),
      costPerPost: decimalString(costPerPost),
      dailyRatePerPost: decimalString(dailyRatePerPost),
      absenceDays,
      absenceDiscount: decimalString(absenceDiscount),
      subtotalAfterAbsences: decimalString(subtotalAfterAbsences),
      imrGlosaValue: decimalString(imrGlosaValue),
      netInvoicePost: decimalString(netInvoicePost),
    };
  });

  if (imrScore < 70) {
    addUniqueWarning(warnings, {
      code: "MEASUREMENT_IMR_SEVERE",
      severity: "WARNING",
      message:
        "Pontuação do IMR abaixo de 70 pontos (ajuste severo). Verifique no instrumento contratual a incidência de sanções administrativas ou notificação por inexecução parcial.",
    });
  }

  if (totalAbsenceDiscount.gt(0)) {
    addUniqueWarning(warnings, {
      code: "MEASUREMENT_ABSENCES_RECORDED",
      severity: "INFO",
      message:
        "Foram lançadas faltas sem reposição na competência. Anexe a folha de ponto e o registro de fiscalização técnica ao processo de pagamento.",
    });
  }

  return {
    competence,
    workingDaysPerMonth: decimalString(workingDays),
    imrScore,
    appliedBand,
    imrGlosaPercent: decimalString(imrGlosaPercent),
    contractedMonthlyTotal: decimalString(contractedMonthlyTotal),
    totalAbsenceDiscount: decimalString(totalAbsenceDiscount),
    subtotalAfterAbsences: decimalString(subtotalAfterAbsencesTotal),
    imrGlosaTotal: decimalString(imrGlosaTotal),
    netInvoiceTotal: decimalString(netInvoiceTotal),
    posts,
    warnings,
  };
}

/**
 * RF05 — Comparativo Conta-Depósito Vinculada × Pagamento pelo Fato Gerador
 * (art. 121, § 3º, Lei nº 14.133/2021).
 * Separa o custo mensal em parcela fixa mensal (remuneração, encargos diretos sobre M1,
 * benefícios, insumos e M6 proporcional) e parcelas eventuais/variáveis sob demanda
 * (M2.1 13º/férias+1/3, encargos M2.2 incidentes sobre M2.1, M3 provisões de rescisão,
 * M4 reposição de ausências e M6 proporcional).
 */
export function calculateFactGenerator(
  input: CalculationInput,
  baseResult?: CalculationResult,
): FactGeneratorResult {
  const base = calculateOrUse(input, baseResult);
  requireValidResult(base, "FACT_GENERATOR");

  const warnings: Warning[] = [];
  const contractPosts = base.contracts[0]?.posts ?? [];

  let totalMonthlySum = new Decimal(0);
  let fixedMonthlySum = new Decimal(0);
  let variableMonthlySum = new Decimal(0);
  let linkedAccountMonthlySum = new Decimal(0);

  const posts: FactGeneratorPostResult[] = contractPosts.map((post) => {
    const employees = safeDecimal(post.quantity).times(safeDecimal(post.coverageFactor));
    const totalMonthly = money(safeDecimal(post.contractCost));

    const m1 = post.modules.find((item) => item.code === "M1");
    const m21 = post.modules.find((item) => item.code === "M2.1");
    const m22 = post.modules.find((item) => item.code === "M2.2");
    const m23 = post.modules.find((item) => item.code === "M2.3");
    const m3 = post.modules.find((item) => item.code === "M3");
    const m4 = post.modules.find((item) => item.code === "M4");
    const groupM5 = post.contractModules?.find((item) => item.code === "M5") ?? post.modules.find((item) => item.code === "M5");
    const isGroupM5 = Boolean(post.contractModules?.find((item) => item.code === "M5"));

    const m1Emp = safeDecimal(m1?.total ?? "0");
    const m21Emp = safeDecimal(m21?.total ?? "0");
    const m22Emp = safeDecimal(m22?.total ?? "0");
    const m23Emp = safeDecimal(m23?.total ?? "0");
    const m3Emp = safeDecimal(m3?.total ?? "0");
    const m4Emp = safeDecimal(m4?.total ?? "0");

    // Identifica parcela de M2.2 que incidiu sobre M2.1 (quando base da rubrica inclui M2.1).
    let m22OnEventsEmp = new Decimal(0);
    for (const row of m22?.rubrics ?? []) {
      const rowBase = safeDecimal(row.base);
      const rowRate = safeDecimal(row.rate ?? "0");
      if (rowBase.gt(m1Emp) && m21Emp.gt(0) && rowRate.gt(0)) {
        const excessBase = Decimal.min(rowBase.minus(m1Emp), m21Emp);
        m22OnEventsEmp = m22OnEventsEmp.plus(excessBase.times(rowRate));
      }
    }
    const m22FixedEmp = nonNegative(m22Emp.minus(m22OnEventsEmp));

    const m5Contract = isGroupM5
      ? safeDecimal(groupM5?.total ?? "0")
      : safeDecimal(groupM5?.total ?? "0").times(employees);

    const fixedDirect = m1Emp.plus(m22FixedEmp).plus(m23Emp).times(employees).plus(m5Contract);
    const thirteenthAndVacation = m21Emp.times(employees);
    const module22OnEvents = m22OnEventsEmp.times(employees);
    const terminationProvisions = m3Emp.times(employees);
    const absenceReplacement = m4Emp.times(employees);
    const variableDirect = thirteenthAndVacation
      .plus(module22OnEvents)
      .plus(terminationProvisions)
      .plus(absenceReplacement);

    const directTotal = fixedDirect.plus(variableDirect);

    let fixedMonthly: Decimal;
    let variableMonthly: Decimal;
    if (directTotal.gt(0) && totalMonthly.gt(0)) {
      fixedMonthly = money(totalMonthly.times(fixedDirect).div(directTotal));
      variableMonthly = money(nonNegative(totalMonthly.minus(fixedMonthly)));
    } else {
      fixedMonthly = totalMonthly;
      variableMonthly = new Decimal(0);
    }

    const proportionalM6 = money(nonNegative(variableMonthly.minus(variableDirect)));

    // Retenção equivalente da Conta-Depósito Vinculada (13º + férias+1/3 + multa FGTS + incidência M2.2).
    const thirteenth = rubricValue(m21, "M21_THIRTEENTH");
    const vacationPlusThird = rubricValue(m21, "M21_VACATION_THIRD");
    const fgtsFine = rubricValue(m3, "M3_MULTA_FGTS");
    const m22Rate = effectiveModule22Rate(m22);
    const linkedPerEmp = thirteenth
      .plus(vacationPlusThird)
      .plus(fgtsFine)
      .plus(thirteenth.plus(vacationPlusThird).times(m22Rate));
    const linkedAccountMonthly = money(linkedPerEmp.times(employees));

    totalMonthlySum = totalMonthlySum.plus(totalMonthly);
    fixedMonthlySum = fixedMonthlySum.plus(fixedMonthly);
    variableMonthlySum = variableMonthlySum.plus(variableMonthly);
    linkedAccountMonthlySum = linkedAccountMonthlySum.plus(linkedAccountMonthly);

    return {
      postId: post.postId,
      code: post.code,
      role: post.role,
      employees: decimalString(employees),
      totalMonthly: decimalString(totalMonthly),
      fixedMonthly: decimalString(fixedMonthly),
      variableMonthly: decimalString(variableMonthly),
      linkedAccountMonthly: decimalString(linkedAccountMonthly),
      eventsBreakdown: {
        thirteenthAndVacation: decimalString(thirteenthAndVacation),
        module22OnEvents: decimalString(module22OnEvents),
        terminationProvisions: decimalString(terminationProvisions),
        absenceReplacement: decimalString(absenceReplacement),
        proportionalM6: decimalString(proportionalM6),
      },
      fixedAnnual: decimalString(fixedMonthly.times(MONTHS_PER_YEAR)),
      variableAnnual: decimalString(variableMonthly.times(MONTHS_PER_YEAR)),
    };
  });

  const variableSharePercent = totalMonthlySum.gt(0)
    ? money(variableMonthlySum.div(totalMonthlySum).times(100))
    : new Decimal(0);

  const totalAnnual = totalMonthlySum.times(MONTHS_PER_YEAR);
  const fixedAnnualTotal = fixedMonthlySum.times(MONTHS_PER_YEAR);
  const variableAnnualTotal = variableMonthlySum.times(MONTHS_PER_YEAR);
  const linkedAccountAnnualTotal = linkedAccountMonthlySum.times(MONTHS_PER_YEAR);

  addUniqueWarning(warnings, {
    code: "FACT_GENERATOR_ADMINISTRATIVE_CAPACITY",
    severity: "INFO",
    message:
      "O Pagamento pelo Fato Gerador (art. 121, § 3º, II, Lei nº 14.133/2021) reduz desembolso antecipado, mas exige controle mensal rigoroso de ocorrências (férias, 13º, rescisões e ausências) pela fiscalização administrativa.",
  });

  return {
    totalMonthly: decimalString(totalMonthlySum),
    totalAnnual: decimalString(totalAnnual),
    fixedMonthlyTotal: decimalString(fixedMonthlySum),
    fixedAnnualTotal: decimalString(fixedAnnualTotal),
    variableMonthlyTotal: decimalString(variableMonthlySum),
    variableAnnualTotal: decimalString(variableAnnualTotal),
    variableSharePercent: decimalString(variableSharePercent),
    linkedAccountMonthlyTotal: decimalString(linkedAccountMonthlySum),
    linkedAccountAnnualTotal: decimalString(linkedAccountAnnualTotal),
    maxAnnualCashFlowSavings: decimalString(variableAnnualTotal),
    posts,
    warnings,
  };
}
