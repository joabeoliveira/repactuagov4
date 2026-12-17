import { Decimal, decimalString } from "./decimal.js";
import type {
  CalculationInput,
  CalculationResult,
  DecimalString,
  ModuleResult,
  PostResult,
} from "./types.js";

export interface ProposalPostEntry {
  postId: string;
  code: string;
  role: string;
  salaryBase: string;
  module22Total: string;
  module23Total: string;
  module5Total: string;
  indirectAndProfitTotal: string;
  taxTotal: string;
  monthlyTotal: string;
}

export interface ProposalFinding {
  code: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  postCode?: string;
  title: string;
  detail: string;
  legalBasis?: string;
}

export interface ProposalAnalysisOptions {
  bidderName?: string;
  cnpj?: string;
  /** Patamar referencial de indício de inexequibilidade (% do valor estimado). Padrão: 75 (IN SEGES nº 73/2022). */
  inexequibilityThresholdPercent?: number;
}

export interface ProposalPostComparison {
  postId: string;
  code: string;
  role: string;
  quantity: DecimalString;
  coverageFactor: DecimalString;
  referenceSalaryBase: DecimalString;
  proposalSalaryBase: DecimalString;
  referenceModule22: DecimalString;
  proposalModule22: DecimalString;
  referenceModule23: DecimalString;
  proposalModule23: DecimalString;
  referenceModule5: DecimalString;
  proposalModule5: DecimalString;
  referenceIndirectAndProfit: DecimalString;
  proposalIndirectAndProfit: DecimalString;
  referenceTax: DecimalString;
  proposalTax: DecimalString;
  referenceMonthlyTotal: DecimalString;
  proposalMonthlyTotal: DecimalString;
  monthlyDifference: DecimalString;
  discountPercent: DecimalString;
}

export interface ProposalAnalysisResult {
  bidderName: string;
  cnpj: string;
  durationMonths: number;
  inexequibilityThresholdPercent: number;
  referenceMonthlyTotal: DecimalString;
  proposalMonthlyTotal: DecimalString;
  referenceGlobalTotal: DecimalString;
  proposalGlobalTotal: DecimalString;
  monthlyDifference: DecimalString;
  globalDifference: DecimalString;
  /** Percentual de desconto: positivo = abaixo da referência; negativo = acima da referência. */
  discountPercent: DecimalString;
  inexequibilityLimitMonthly: DecimalString;
  inexequibilityLimitGlobal: DecimalString;
  requiresDiligence: boolean;
  overallStatus: "CONFORME" | "DILIGENCIA_RECOMENDADA" | "ACIMA_REFERENCIA";
  posts: ProposalPostComparison[];
  findings: ProposalFinding[];
}

const DEFAULT_INEXEQUIBILITY_THRESHOLD = 75;
const CHARGES_MIN_RATIO = new Decimal("0.85");
const INPUTS_MIN_RATIO = new Decimal("0.60");

function safeDecimal(value: string | number | undefined, fallback = "0"): Decimal {
  try {
    const trimmed = String(value ?? "").trim();
    return new Decimal(trimmed === "" ? fallback : trimmed);
  } catch {
    return new Decimal(fallback);
  }
}

function formatBrl(value: DecimalString | Decimal): string {
  const dec = value instanceof Decimal ? value : safeDecimal(value);
  const negative = dec.isNegative();
  const [whole = "0", cents = "00"] = dec.abs().toFixed(2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}R$ ${grouped},${cents}`;
}

function formatPctBr(value: DecimalString | Decimal): string {
  const dec = value instanceof Decimal ? value : safeDecimal(value);
  return `${dec.toFixed(2).replace(".", ",")}%`;
}

function findModule(modules: ModuleResult[] | undefined, code: string): ModuleResult | undefined {
  return modules?.find((item) => item.code === code);
}

interface ReferencePostBreakdown {
  postId: string;
  code: string;
  role: string;
  quantity: Decimal;
  coverageFactor: Decimal;
  salaryBase: Decimal;
  module22Total: Decimal;
  module23Total: Decimal;
  module5Total: Decimal;
  indirectAndProfitTotal: Decimal;
  taxTotal: Decimal;
  monthlyTotal: Decimal;
}

function extractReferencePostBreakdown(
  input: CalculationInput,
  postResult: PostResult,
): ReferencePostBreakdown {
  const postInput = input.posts.find((item) => item.id === postResult.postId);
  const quantity = safeDecimal(postResult.quantity, "1");
  const coverageFactor = safeDecimal(postResult.coverageFactor, "1");
  const employees = quantity.times(coverageFactor);

  const m1 = findModule(postResult.modules, "M1");
  const salaryFromModule = m1?.rubrics.find((row) => row.code === "M1_SALARY_BASE")?.value;
  const salaryBase = safeDecimal(postInput?.salaryBase ?? salaryFromModule ?? "0");

  const m22 = findModule(postResult.modules, "M2.2");
  const module22Total = safeDecimal(m22?.total ?? "0").times(employees);

  const m23 = findModule(postResult.modules, "M2.3");
  const module23Total = safeDecimal(m23?.total ?? "0").times(employees);

  const groupM5 = findModule(postResult.contractModules, "M5");
  const m5 = findModule(postResult.modules, "M5");
  const module5Total = groupM5
    ? safeDecimal(groupM5.total)
    : safeDecimal(m5?.total ?? "0").times(employees);

  const groupM6 = findModule(postResult.contractModules, "M6");
  const m6 = findModule(postResult.modules, "M6");
  const m6Source = groupM6 ?? m6;
  const m6Scale = groupM6 ? new Decimal(1) : employees;

  const indirectValue = safeDecimal(
    m6Source?.rubrics.find((row) => row.code === "M6_INDIRECT_COST")?.value ?? "0",
  ).times(m6Scale);
  const profitValue = safeDecimal(
    m6Source?.rubrics.find((row) => row.code === "M6_PROFIT")?.value ?? "0",
  ).times(m6Scale);
  const indirectAndProfitTotal = indirectValue.plus(profitValue);

  const taxTotal = (m6Source?.rubrics ?? [])
    .filter((row) => row.code.startsWith("M6_TAX_IN_") || row.code === "M6_TAX_OUT")
    .reduce((sum, row) => sum.plus(safeDecimal(row.value).times(m6Scale)), new Decimal(0));

  const monthlyTotal = safeDecimal(postResult.contractCost);

  return {
    postId: postResult.postId,
    code: postResult.code,
    role: postResult.role,
    quantity,
    coverageFactor,
    salaryBase,
    module22Total,
    module23Total,
    module5Total,
    indirectAndProfitTotal,
    taxTotal,
    monthlyTotal,
  };
}

/**
 * Cria uma proposta inicial preenchida a partir da planilha de referência,
 * aplicando um desconto percentual opcional (ex.: 0, 5, 10 ou 28).
 * O salário-base permanece no piso de referência por padrão (irredutível por CCT),
 * podendo ser editado livremente na análise.
 */
export function createProposalBaselineFromResult(
  input: CalculationInput,
  result: CalculationResult,
  discountPercent = 0,
): ProposalPostEntry[] {
  const contract = result.contracts[0];
  if (!contract) return [];

  const discount = safeDecimal(discountPercent, "0");
  const rawFactor = new Decimal(1).minus(discount.div(100));
  const factor = rawFactor.isNegative() ? new Decimal(0) : rawFactor;

  return contract.posts.map((postResult) => {
    const ref = extractReferencePostBreakdown(input, postResult);
    return {
      postId: ref.postId,
      code: ref.code,
      role: ref.role,
      salaryBase: decimalString(ref.salaryBase),
      module22Total: decimalString(ref.module22Total.times(factor)),
      module23Total: decimalString(ref.module23Total.times(factor)),
      module5Total: decimalString(ref.module5Total.times(factor)),
      indirectAndProfitTotal: decimalString(ref.indirectAndProfitTotal.times(factor)),
      taxTotal: decimalString(ref.taxTotal.times(factor)),
      monthlyTotal: decimalString(ref.monthlyTotal.times(factor)),
    };
  });
}

function normalizeThreshold(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw)) return DEFAULT_INEXEQUIBILITY_THRESHOLD;
  return Math.min(100, Math.max(1, raw));
}

/**
 * Analisa a proposta de um licitante frente à planilha de referência,
 * identificando divergências por posto e indícios de inexequibilidade
 * (IN SEGES/ME nº 73/2022 e Súmula TCU nº 262), sem desclassificação automática.
 */
export function analyzeProposal(
  input: CalculationInput,
  referenceResult: CalculationResult,
  entries: ProposalPostEntry[],
  options: ProposalAnalysisOptions = {},
): ProposalAnalysisResult {
  const contract = referenceResult.contracts[0];
  const durationMonths = Math.max(1, Math.round(input.contract.durationMonths || 12));
  const threshold = normalizeThreshold(options.inexequibilityThresholdPercent);
  const findings: ProposalFinding[] = [];
  const posts: ProposalPostComparison[] = [];

  const entryByPostId = new Map(entries.map((entry) => [entry.postId, entry]));
  const referencePosts = contract?.posts ?? [];

  let referenceMonthlyTotal = new Decimal(0);
  let proposalMonthlyTotal = new Decimal(0);

  for (const postResult of referencePosts) {
    const ref = extractReferencePostBreakdown(input, postResult);
    const entry = entryByPostId.get(ref.postId);

    const proposalSalaryBase = entry ? safeDecimal(entry.salaryBase) : ref.salaryBase;
    const proposalModule22 = entry ? safeDecimal(entry.module22Total) : ref.module22Total;
    const proposalModule23 = entry ? safeDecimal(entry.module23Total) : ref.module23Total;
    const proposalModule5 = entry ? safeDecimal(entry.module5Total) : ref.module5Total;
    const proposalIndirectAndProfit = entry
      ? safeDecimal(entry.indirectAndProfitTotal)
      : ref.indirectAndProfitTotal;
    const proposalTax = entry ? safeDecimal(entry.taxTotal) : ref.taxTotal;
    const proposalMonthly = entry ? safeDecimal(entry.monthlyTotal) : ref.monthlyTotal;

    referenceMonthlyTotal = referenceMonthlyTotal.plus(ref.monthlyTotal);
    proposalMonthlyTotal = proposalMonthlyTotal.plus(proposalMonthly);

    const postDiff = proposalMonthly.minus(ref.monthlyTotal);
    const postDiscountPct = ref.monthlyTotal.gt(0)
      ? ref.monthlyTotal.minus(proposalMonthly).div(ref.monthlyTotal).times(100)
      : new Decimal(0);

    posts.push({
      postId: ref.postId,
      code: ref.code,
      role: ref.role,
      quantity: decimalString(ref.quantity),
      coverageFactor: decimalString(ref.coverageFactor),
      referenceSalaryBase: decimalString(ref.salaryBase),
      proposalSalaryBase: decimalString(proposalSalaryBase),
      referenceModule22: decimalString(ref.module22Total),
      proposalModule22: decimalString(proposalModule22),
      referenceModule23: decimalString(ref.module23Total),
      proposalModule23: decimalString(proposalModule23),
      referenceModule5: decimalString(ref.module5Total),
      proposalModule5: decimalString(proposalModule5),
      referenceIndirectAndProfit: decimalString(ref.indirectAndProfitTotal),
      proposalIndirectAndProfit: decimalString(proposalIndirectAndProfit),
      referenceTax: decimalString(ref.taxTotal),
      proposalTax: decimalString(proposalTax),
      referenceMonthlyTotal: decimalString(ref.monthlyTotal),
      proposalMonthlyTotal: decimalString(proposalMonthly),
      monthlyDifference: decimalString(postDiff),
      discountPercent: decimalString(postDiscountPct),
    });

    // 3. SALARY_BELOW_REFERENCE
    if (ref.salaryBase.gt(0) && proposalSalaryBase.lt(ref.salaryBase)) {
      findings.push({
        code: "SALARY_BELOW_REFERENCE",
        severity: "CRITICAL",
        postCode: ref.code,
        title: `Salário-base abaixo da referência/CCT (${ref.code})`,
        detail: `O salário-base ofertado (${formatBrl(proposalSalaryBase)}) para ${ref.role} é inferior ao piso de referência (${formatBrl(ref.salaryBase)}). Solicitar adequação ou comprovação de instrumento coletivo aplicável em diligência.`,
        legalBasis: "Art. 7º da CF/1988; CLT; IN SEGES/MP nº 5/2017",
      });
    }

    // 4. CHARGES_BELOW_EXPECTED (Submódulo 2.2 < 85% da referência)
    if (ref.module22Total.gt(0) && proposalModule22.lt(ref.module22Total.times(CHARGES_MIN_RATIO))) {
      const ratioPct = proposalModule22.div(ref.module22Total).times(100);
      findings.push({
        code: "CHARGES_BELOW_EXPECTED",
        severity: "WARNING",
        postCode: ref.code,
        title: `Encargos sociais (Submódulo 2.2) abaixo do esperado (${ref.code})`,
        detail: `O Submódulo 2.2 ofertado (${formatBrl(proposalModule22)}) representa ${formatPctBr(ratioPct)} do valor de referência (${formatBrl(ref.module22Total)}), abaixo do limiar de 85%. Verificar enquadramento tributário (ex.: Simples Nacional Anexo IV, RAT/FAP, contribuições a terceiros) em diligência.`,
        legalBasis: "Anexo VII-D da IN SEGES/MP nº 5/2017; LC nº 123/2006, art. 18, § 5º-C",
      });
    }

    // 5. ZERO_OR_NEGATIVE_MARGIN (CI + Lucro <= 0)
    if (proposalIndirectAndProfit.lte(0)) {
      findings.push({
        code: "ZERO_OR_NEGATIVE_MARGIN",
        severity: "WARNING",
        postCode: ref.code,
        title: `Custos indiretos e lucro zerados ou negativos (${ref.code})`,
        detail: `A soma de custos indiretos e lucro (${formatBrl(proposalIndirectAndProfit)}) para ${ref.role} está zerada ou negativa. Recomenda-se diligência para verificar a sustentabilidade econômico-financeira da proposta ao longo da vigência.`,
        legalBasis: "Acórdão TCU nº 2.622/2013-Plenário; Súmula TCU nº 262",
      });
    }

    // 6. INPUTS_BELOW_EXPECTED (Módulo 5 < 60% da referência)
    if (ref.module5Total.gt(0) && proposalModule5.lt(ref.module5Total.times(INPUTS_MIN_RATIO))) {
      const ratioPct = proposalModule5.div(ref.module5Total).times(100);
      findings.push({
        code: "INPUTS_BELOW_EXPECTED",
        severity: "WARNING",
        postCode: ref.code,
        title: `Insumos (Módulo 5) abaixo do esperado (${ref.code})`,
        detail: `O Módulo 5 ofertado (${formatBrl(proposalModule5)}) corresponde a ${formatPctBr(ratioPct)} da referência (${formatBrl(ref.module5Total)}), abaixo de 60%. Verificar em diligência se todos os uniformes, EPIs, materiais e equipamentos exigidos no termo de referência foram cotados.`,
        legalBasis: "Anexo VII-D da IN SEGES/MP nº 5/2017; art. 59, § 2º, da Lei nº 14.133/2021",
      });
    }
  }

  // Fallback para o total consolidado do contrato quando houver referência válida
  if (contract && referencePosts.length === 0) {
    referenceMonthlyTotal = safeDecimal(contract.totalMonthly);
  }

  const referenceGlobalTotal = referenceMonthlyTotal.times(durationMonths);
  const proposalGlobalTotal = proposalMonthlyTotal.times(durationMonths);
  const monthlyDifference = proposalMonthlyTotal.minus(referenceMonthlyTotal);
  const globalDifference = proposalGlobalTotal.minus(referenceGlobalTotal);

  const discountPercent = referenceMonthlyTotal.gt(0)
    ? referenceMonthlyTotal.minus(proposalMonthlyTotal).div(referenceMonthlyTotal).times(100)
    : new Decimal(0);

  const inexequibilityLimitMonthly = referenceMonthlyTotal.times(threshold).div(100);
  const inexequibilityLimitGlobal = inexequibilityLimitMonthly.times(durationMonths);

  // 1. ABOVE_REFERENCE
  if (referenceMonthlyTotal.gt(0) && proposalMonthlyTotal.gt(referenceMonthlyTotal)) {
    const excessPct = proposalMonthlyTotal
      .minus(referenceMonthlyTotal)
      .div(referenceMonthlyTotal)
      .times(100);
    findings.unshift({
      code: "ABOVE_REFERENCE",
      severity: "CRITICAL",
      title: "Proposta acima do valor máximo estimado",
      detail: `O valor mensal ofertado (${formatBrl(proposalMonthlyTotal)}) supera em ${formatPctBr(excessPct)} o valor mensal de referência (${formatBrl(referenceMonthlyTotal)}). Recomenda-se negociação com a licitante para redução ao limite estimado antes de eventual desclassificação.`,
      legalBasis: "Art. 59, III, e art. 61 da Lei nº 14.133/2021",
    });
  }

  // 2. BELOW_INEXEQUIBILITY_THRESHOLD
  if (referenceMonthlyTotal.gt(0) && proposalMonthlyTotal.lt(inexequibilityLimitMonthly)) {
    const proposalRatioPct = proposalMonthlyTotal.div(referenceMonthlyTotal).times(100);
    findings.unshift({
      code: "BELOW_INEXEQUIBILITY_THRESHOLD",
      severity: "CRITICAL",
      title: `Indício de inexequibilidade (abaixo de ${threshold}% da referência)`,
      detail: `O valor mensal ofertado (${formatBrl(proposalMonthlyTotal)}, equivalente a ${formatPctBr(proposalRatioPct)} da referência) está abaixo do patamar referencial de ${threshold}% (${formatBrl(inexequibilityLimitMonthly)}). Trata-se de presunção relativa que exige diligência prévia para demonstração da exequibilidade pela licitante, vedada a desclassificação automática.`,
      legalBasis: "IN SEGES/ME nº 73/2022; art. 59, III e § 2º, da Lei nº 14.133/2021; Súmula TCU nº 262",
    });
  }

  const hasAboveReference = findings.some((item) => item.code === "ABOVE_REFERENCE");
  const requiresDiligence = findings.some(
    (item) => item.code !== "ABOVE_REFERENCE" && item.severity !== "INFO",
  );

  const overallStatus: ProposalAnalysisResult["overallStatus"] = hasAboveReference
    ? "ACIMA_REFERENCIA"
    : requiresDiligence
      ? "DILIGENCIA_RECOMENDADA"
      : "CONFORME";

  return {
    bidderName: options.bidderName?.trim() ?? "",
    cnpj: options.cnpj?.trim() ?? "",
    durationMonths,
    inexequibilityThresholdPercent: threshold,
    referenceMonthlyTotal: decimalString(referenceMonthlyTotal),
    proposalMonthlyTotal: decimalString(proposalMonthlyTotal),
    referenceGlobalTotal: decimalString(referenceGlobalTotal),
    proposalGlobalTotal: decimalString(proposalGlobalTotal),
    monthlyDifference: decimalString(monthlyDifference),
    globalDifference: decimalString(globalDifference),
    discountPercent: decimalString(discountPercent),
    inexequibilityLimitMonthly: decimalString(inexequibilityLimitMonthly),
    inexequibilityLimitGlobal: decimalString(inexequibilityLimitGlobal),
    requiresDiligence,
    overallStatus,
    posts,
    findings,
  };
}

/**
 * Gera uma minuta formal de diligência em português do Brasil, fundamentada na
 * Súmula TCU nº 262 e no art. 59, § 2º, da Lei nº 14.133/2021, pronta para
 * revisão e cópia pelo pregoeiro ou agente de contratação para o SEI / Compras.gov.br.
 */
export function buildDiligenceDraft(
  analysis: ProposalAnalysisResult,
  context: {
    bidderName?: string;
    cnpj?: string;
    referenceDate: string;
    organizationName?: string;
  },
): string {
  const organization = context.organizationName?.trim() || "Órgão/Entidade Contratante";
  const bidder = context.bidderName?.trim() || analysis.bidderName || "[Razão social da licitante]";
  const cnpj = context.cnpj?.trim() || analysis.cnpj || "[CNPJ não informado]";
  const discountDec = safeDecimal(analysis.discountPercent);
  const discountSummary = discountDec.isNegative()
    ? `acréscimo de ${formatPctBr(discountDec.abs())} em relação à referência`
    : `desconto de ${formatPctBr(discountDec)} em relação à referência`;

  const lines: string[] = [
    "MINUTA DE DILIGÊNCIA — ANÁLISE DE PROPOSTA E EXEQUIBILIDADE",
    "============================================================",
    `Órgão/Entidade: ${organization}`,
    `Licitante: ${bidder}`,
    `CNPJ: ${cnpj}`,
    `Data-base da planilha de referência: ${context.referenceDate}`,
    `Vigência considerada: ${analysis.durationMonths} meses`,
    "",
    "1. RESUMO COMPARATIVO",
    `- Valor mensal estimado (referência): ${formatBrl(analysis.referenceMonthlyTotal)} (global: ${formatBrl(analysis.referenceGlobalTotal)})`,
    `- Valor mensal ofertado (proposta): ${formatBrl(analysis.proposalMonthlyTotal)} (global: ${formatBrl(analysis.proposalGlobalTotal)})`,
    `- Variação apurada: ${discountSummary}`,
    `- Patamar referencial de exequibilidade (${analysis.inexequibilityThresholdPercent}%): ${formatBrl(analysis.inexequibilityLimitMonthly)}/mês`,
    "",
    "2. FUNDAMENTAÇÃO LEGAL E JURISPRUDENCIAL",
    "Com fundamento no art. 59, inciso III e § 2º, da Lei nº 14.133/2021, na Instrução Normativa SEGES/ME nº 73/2022 e na Súmula TCU nº 262, convoca-se a licitante acima identificada para, em sede de diligência prévia, apresentar esclarecimentos e comprovação documental da exequibilidade e da conformidade de sua proposta.",
    "Ressalta-se que os parâmetros abaixo constituem indícios relativos que demandam oportunização de demonstração pela licitante, não implicando desclassificação automática.",
    "",
    "3. PONTOS OBJETO DE ESCLARECIMENTO E COMPROVAÇÃO",
  ];

  if (analysis.findings.length === 0) {
    lines.push(
      "Não foram identificados indícios automáticos de inexequibilidade ou divergências relevantes nos critérios verificados. Caso o agente de contratação julgue necessário, insira abaixo eventuais pedidos complementares de esclarecimento sobre a planilha de custos.",
    );
  } else {
    analysis.findings.forEach((finding, index) => {
      const postPrefix = finding.postCode ? `[Posto ${finding.postCode}] ` : "";
      lines.push(`${index + 1}. ${postPrefix}${finding.title}`);
      lines.push(`   Detalhamento: ${finding.detail}`);
      if (finding.legalBasis) {
        lines.push(`   Base normativa: ${finding.legalBasis}`);
      }
    });
  }

  lines.push(
    "",
    "4. DOCUMENTOS SUGERIDOS E PRAZO DE RESPOSTA",
    "Solicita-se o encaminhamento, no prazo sugerido de 2 (dois) dias úteis (ajustar conforme edital), via sistema Compras.gov.br ou protocolo indicado:",
    "a) Planilha de Custos e Formação de Preços (PCFP) detalhada e editável, com memória de cálculo de todos os módulos;",
    "b) Cópia da Convenção ou Acordo Coletivo de Trabalho (CCT/ACT) vigente utilizada como base salarial e de benefícios;",
    "c) Comprovação do regime tributário, alíquotas efetivas de PIS/COFINS (quando Lucro Real) e extrato do FAP/RAT;",
    "d) Notas fiscais, contratos similares em execução ou justificativa técnica que demonstre a viabilidade dos insumos e da margem ofertada.",
    "",
    "5. RESSALVA",
    "Minuta gerada como apoio técnico à instrução processual. Revisar prazos, número do processo SEI e cláusulas do edital antes do envio oficial. A ausência de manifestação ou a não comprovação da exequibilidade será avaliada motivadamente nos autos, nos termos da Súmula TCU nº 262 e do art. 59, § 2º, da Lei nº 14.133/2021.",
  );

  return lines.join("\n");
}
