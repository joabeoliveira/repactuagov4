import { Decimal, decimalString } from "../../dist/src/engine/decimal.js";
import type { CalculationInput, CalculationResult, InputItem, LinkedAccountResult, ReadjustmentResult, ReequilibriumResult, RepactuationResult, RenewalProjection, TaxProfile, TaxTransitionProjection } from "@/engine/types";
import {
  dispensaHypothesisLabel,
  evaluateDispensa,
  evaluateSrp,
  procurementModeLabel,
  type ProcurementSettings,
} from "../app/procurement-mode";

/**
 * Célula com fórmula A1 e valor em cache (o snapshot exato produzido pelo
 * motor). O Excel/LibreOffice recalcula a fórmula ao abrir, mas mantém o
 * valor em cache até o primeiro recálculo.
 */
export type ExportFormulaCell = { formula: string; value: string | number };

export type ExportCell = string | number | boolean | null | ExportFormulaCell;

const NUMERIC_TEXT = /^-?(?:\d+\.?\d*|\.\d+)$/;

export function isFormulaCell(value: ExportCell | undefined): value is ExportFormulaCell {
  return typeof value === "object" && value !== null && "formula" in value;
}

/**
 * Usa sumFormula quando o bloco numérico confere com o valor do motor; caso
 * contrário preserva o valor estático, mantendo a paridade do arquivo.
 */
export function sumFormulaOrValue(column: string, firstRow: number, values: ExportCell[], expected: string | number): ExportCell {
  try {
    return sumFormula(column, firstRow, values, expected);
  } catch {
    return typeof expected === "number" ? String(expected) : expected;
  }
}

function numericCacheText(value: string | number): string {
  const text = typeof value === "number" ? String(value) : value.trim();
  if (!NUMERIC_TEXT.test(text) || !Number.isFinite(Number(text))) {
    throw new Error(`Valor em cache de fórmula inválido: ${String(value)}`);
  }
  return text;
}

/** Nome de coluna A1 a partir do índice base 0 (0 = A, 1 = B, ...). */
export function columnLetter(columnIndex: number): string {
  let n = columnIndex + 1;
  let name = "";
  while (n > 0) {
    const remainder = (n - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

/** Referência A1 (ex.: 0, 1 -> "B1") a partir de índices base 0 de linha e coluna. */
export function cellReference(rowIndex: number, columnIndex: number): string {
  return `${columnLetter(columnIndex)}${rowIndex + 1}`;
}

/** Monta uma célula de fórmula validando a sintaxe do valor em cache numérico. */
export function formulaCell(formula: string, value: string | number): ExportFormulaCell {
  const normalized = formula.trim().replace(/^=/, "");
  if (!normalized) throw new Error("Fórmula XLSX vazia.");
  return { formula: normalized, value: numericCacheText(value) };
}

/**
 * Emite uma fórmula derivada somente quando o cálculo reproduz exatamente o
 * valor do motor (arredondamento monetário de 2 casas, ROUND_HALF_UP). Se não
 * reproduzir, preserva o valor estático para não quebrar a paridade do XLSX.
 */
export function derivedFormula(formula: string, computed: Decimal | string | number, expected: string | number): ExportCell {
  const expectedText = numericCacheText(expected);
  const computedText = decimalString(computed);
  return computedText === decimalString(expectedText) ? formulaCell(formula, expectedText) : expectedText;
}

/**
 * Gera SUM(COLUNA<primeira>:COLUNA<última>) cobrindo apenas o bloco de
 * números informado. Células vazias/None são ignoradas pelo SUM e pelo valor
 * em cache; células textuais são rejeitadas para não contaminar o total. O
 * total em cache precisa conferir com o valor produzido pelo motor.
 */
export function sumFormula(column: string, firstRow: number, values: ExportCell[], expected: string | number): ExportFormulaCell {
  if (!/^[A-Z]+$/.test(column)) throw new Error(`Coluna de fórmula inválida: ${column}`);
  if (!Number.isInteger(firstRow) || firstRow < 1) throw new Error("Linha inicial de fórmula inválida.");
  if (!values.length) throw new Error("Intervalo de soma vazio.");
  let total = new Decimal(0);
  let numericCount = 0;
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;
    const numeric = isFormulaCell(value) ? value.value : value;
    if (typeof numeric === "string") {
      if (!NUMERIC_TEXT.test(numeric.trim())) throw new Error(`SUM não pode somar célula textual: ${numeric}`);
      total = total.plus(numeric.trim());
      numericCount++;
    } else if (typeof numeric === "number" && Number.isFinite(numeric)) {
      total = total.plus(numeric);
      numericCount++;
    } else if (typeof numeric !== "boolean") {
      throw new Error("SUM recebeu célula inválida.");
    }
  }
  if (!numericCount) throw new Error("Intervalo de soma sem valores numéricos.");
  const expectedText = numericCacheText(expected);
  if (decimalString(total) !== decimalString(expectedText)) {
    throw new Error(`Soma ${column}${firstRow} não confere com o valor do motor: ${decimalString(total)} != ${expectedText}`);
  }
  const lastRow = firstRow + values.length - 1;
  return formulaCell(`SUM(${column}${firstRow}:${column}${lastRow})`, expectedText);
}

export type ExportSheetModel = {
  name: string;
  columns: string[];
  rows: ExportCell[][];
  columnWidths: number[];
};

export type ExportOrgHeader = {
  organizationName?: string;
  uasg?: string;
};

export type ExportWorkbookModel = {
  filename: string;
  title: string;
  disclaimer: string;
  engineVersion: string;
  parameterSnapshotId: string;
  orgHeader?: ExportOrgHeader;
  sheets: ExportSheetModel[];
};

export type ExportAdjustments = {
  renewal?: RenewalProjection;
  linkedAccount?: LinkedAccountResult;
  repactuation?: RepactuationResult;
  readjustment?: ReadjustmentResult;
  reequilibrium?: ReequilibriumResult;
  taxTransition?: TaxTransitionProjection;
  procurement?: ProcurementSettings;
  orgHeader?: ExportOrgHeader;
};

const DISCLAIMER = "AMBIENTE DEMONSTRATIVO · Valores e parâmetros não homologados. Confira as fontes e revise os cálculos antes de qualquer uso.";

export function rateLabel(profile: TaxProfile): string {
  switch (profile.type) {
    case "LUCRO_REAL": return "Lucro Real";
    case "LUCRO_PRESUMIDO": return "Lucro Presumido";
    case "SIMPLES_ANEXO_IV": return "Simples Nacional · Anexo IV";
    case "DESONERADO_CPRB": return "Desoneração · CPRB";
  }
}

function inputRows(input: CalculationInput) {
  const postById = new Map(input.posts.map((post) => [post.id, post]));
  const allocations: Array<{ item: InputItem; ownerId?: string }> = [
    ...input.globalInputs.map((item) => ({ item })),
    ...input.posts.flatMap((post) => (post.inputs ?? []).map((item) => ({ item, ownerId: post.id }))),
  ];
  const allocationLabel: Record<NonNullable<InputItem["allocation"]>, string> = {
    EMPLOYEE: "Por empregado",
    POST: "Por posto",
    GLOBAL: "Global",
  };

  return allocations.map(({ item, ownerId }) => {
    const post = ownerId ? postById.get(ownerId) : undefined;
    const eligible = item.eligiblePostIds?.map((id) => postById.get(id)?.code ?? id).join(", ") ?? "";
    const allocation = item.allocation ?? (ownerId || item.postId ? "EMPLOYEE" : "GLOBAL");
    return [
      post?.code ?? (allocation === "GLOBAL" ? "Contrato · global" : postById.get(item.postId ?? "")?.code ?? ""),
      item.category ?? "",
      item.label ?? "",
      item.unit ?? "",
      item.technicalSpecification ?? "",
      allocationLabel[allocation],
      eligible,
      item.quantity,
      item.unitValue,
      item.residualValue ?? "",
      item.usefulLifeMonths ?? "",
      item.replacementFrequencyMonths ?? "",
      item.sizeReference ?? "",
      item.certificateNumber ?? "",
      item.certificateExpiresAt ?? "",
      item.priceSource ?? "",
      item.sourceDate ?? "",
      item.researchedAt ?? "",
      item.allocationReason ?? "",
    ];
  });
}

function procurementSummaryRows(
  procurement: ProcurementSettings | undefined,
  input: CalculationInput,
  result: CalculationResult,
): ExportCell[][] {
  if (!procurement) return [];
  const rows: ExportCell[][] = [
    ["", ""],
    ["MODALIDADE DA CONTRATAÇÃO", ""],
    ["Modalidade", procurementModeLabel(procurement.mode)],
  ];
  if (procurement.mode === "DISPENSA") {
    const evaluation = evaluateDispensa(procurement.dispensa, input, result);
    rows.push(["Hipótese da dispensa", dispensaHypothesisLabel(procurement.dispensa.hypothesis)]);
    if (procurement.dispensa.hypothesis === "VALOR_SERVICOS") {
      rows.push(["Limite de referência informado (R$)", evaluation.limitValue ?? procurement.dispensa.valueLimit]);
      rows.push([
        "Situação frente ao limite",
        evaluation.limitStatus === "WITHIN_LIMIT"
          ? "Dentro do limite"
          : evaluation.limitStatus === "ABOVE_LIMIT"
            ? "Acima do limite"
            : "Limite inválido",
      ]);
    } else if (procurement.dispensa.hypothesis === "EMERGENCIAL") {
      rows.push([
        "Prazo emergencial (art. 75, VIII)",
        evaluation.emergencialExceeds12Months
          ? "Atenção: vigência superior a 12 meses"
          : "Compatível (até 12 meses, vedada prorrogação)",
      ]);
    }
    if (procurement.dispensa.legalBasisNote.trim()) {
      rows.push(["Fundamento informado", procurement.dispensa.legalBasisNote.trim()]);
    }
  } else if (procurement.mode === "SRP") {
    const srpEval = evaluateSrp(procurement.srp, input, result);
    rows.push(["Vigência estimada da ata (meses)", srpEval.ataMonths]);
    rows.push(["Valor mensal máximo estimado (R$)", srpEval.totalMonthlyMax]);
    rows.push(["Valor total estimado da ata (R$)", srpEval.totalAtaValue]);
    for (const post of srpEval.posts) {
      rows.push([
        `SRP · ${post.code} (mín. ${post.minQuantity} / máx. ${post.maxQuantity} · unit. ${post.unitMonthlyPrice})`,
        post.maxAtaValue,
      ]);
    }
  }
  return rows;
}

export function buildExportWorkbookModel(input: CalculationInput, result: CalculationResult, adjustments: ExportAdjustments = {}): ExportWorkbookModel {
  const contract = result.contracts[0];
  const monthly = contract?.totalMonthly ?? "0.00";
  const global = new Decimal(monthly).times(input.contract.durationMonths).toFixed(2);
  const profile = rateLabel(input.taxProfile);
  const organizationName = adjustments.orgHeader?.organizationName?.trim() || "";
  const uasg = adjustments.orgHeader?.uasg?.trim() || "";
  const normalizedOrgHeader: ExportOrgHeader | undefined = organizationName || uasg
    ? { ...(organizationName ? { organizationName } : {}), ...(uasg ? { uasg } : {}) }
    : undefined;
  const orgRows: ExportCell[][] = [
    ...(organizationName ? [["Órgão / Entidade", organizationName]] : []),
    ...(uasg ? [["UASG", uasg]] : []),
  ];
  // Linha 1 = cabeçalho; rows[0] = linha 2. Sem orgRows: prazo = B9, mensal = B14.
  const durationRow = 9 + orgRows.length;
  const monthlyRow = 14 + orgRows.length;
  const summary: ExportSheetModel = {
    name: "Resumo Geral",
    columns: ["Campo", "Valor"],
    columnWidths: [34, 72],
    rows: [
      ["PLANILHAGOV · FORMAÇÃO DE PREÇOS", ""],
      ["Classificação", DISCLAIMER],
      ...orgRows,
      ["Identificador da simulação", input.calculationId],
      ["Data de referência", input.referenceDate],
      ["Município (código informado)", input.contract.municipalityId],
      ["Regime", input.regime],
      ["Perfil tributário", profile],
      ["Prazo do contrato (meses)", input.contract.durationMonths],
      ["Dias úteis mensais considerados", String(input.contract.workingDaysPerMonth)],
      ["Situação do cálculo", result.status],
      ["Versão do motor", result.engineVersion],
      ["Identificador do snapshot de parâmetros", result.parameterSnapshotId],
      ["Valor mensal total (R$)", monthly],
      // Valor global = valor mensal × prazo em meses (B14*B9 quando não há linhas de órgão)
      [`Valor global estimado · ${input.contract.durationMonths} meses (R$)`, derivedFormula(`B${monthlyRow}*B${durationRow}`, new Decimal(monthly).times(input.contract.durationMonths), global)],
      ["", ""],
      ["CONSOLIDAÇÃO POR MÓDULO", ""],
      ...((contract?.modules ?? []).map((module) => [`${module.code} · ${module.label}`, module.total])),
      ...procurementSummaryRows(adjustments.procurement, input, result),
    ],
  };

  const posts: ExportSheetModel = {
    name: "Postos",
    columns: ["Código", "Função", "Quantidade", "Fator de cobertura", "Custo unitário do resultado (R$)", "Custo por posto (R$)", "Custo contratual (R$)"],
    columnWidths: [18, 38, 14, 20, 28, 24, 24],
    rows: (contract?.posts ?? []).map((post, index) => {
      const row = index + 2;
      const quantity = new Decimal(post.quantity);
      const costPerPost = quantity.isZero()
        ? derivedFormula(`ROUND(E${row}*D${row},2)`, new Decimal(post.employeeCost).times(post.coverageFactor), post.costPerPost)
        : derivedFormula(`ROUND(G${row}/C${row},2)`, new Decimal(post.contractCost).div(post.quantity), post.costPerPost);
      const contractCost = quantity.isZero()
        ? post.contractCost
        : derivedFormula(`ROUND(F${row}*C${row},2)`, new Decimal(post.costPerPost).times(post.quantity), post.contractCost);
      return [post.code, post.role, post.quantity, post.coverageFactor, post.employeeCost, costPerPost, contractCost];
    }),
  };

  const memory: ExportSheetModel = {
    name: "Memória por posto",
    columns: ["Posto", "Função", "Código do módulo", "Módulo", "Código da rubrica", "Rubrica", "Base", "Taxa", "Valor (R$)", "Fórmula descritiva", "Referências legais informadas", "IDs de parâmetros"],
    columnWidths: [16, 32, 16, 32, 24, 42, 18, 14, 20, 72, 44, 32],
    rows: (contract?.posts ?? []).flatMap((post) => post.modules.flatMap((module) => module.rubrics.map((rubric) => [
      post.code,
      post.role,
      module.code,
      module.label,
      rubric.code,
      rubric.label,
      rubric.base,
      rubric.rate ?? "",
      rubric.value,
      rubric.formula,
      rubric.legalReferences.join("; "),
      rubric.parameterIds.join("; "),
    ]))),
  };

  const postSheets: ExportSheetModel[] = (contract?.posts ?? []).map((post, index) => {
    const rows: ExportCell[][] = [];
    for (const module of post.modules) {
      const blockStart = rows.length;
      for (const rubric of module.rubrics) {
        rows.push([
          "Rubrica",
          module.code,
          module.label,
          rubric.code,
          rubric.label,
          rubric.base,
          rubric.rate ?? "",
          rubric.value,
          rubric.formula,
          rubric.legalReferences.join("; "),
          rubric.parameterIds.join("; "),
        ]);
      }
      // M2.3 tem linhas informativas (bruto/desconto de VT) fora do total; o
      // M6 tem total igual ao preço final (última rubrica), não à soma das linhas.
      const selected = module.rubrics
        .map((rubric, rubricIndex) => ({ rubric, rubricIndex }))
        .filter(({ rubric }) => module.code === "M2.3"
          ? rubric.code !== "M23_VT_GROSS" && rubric.code !== "M23_VT_DISCOUNT"
          : module.code === "M6"
            ? rubric.code === "M6_FINAL_PRICE"
            : true);
      const firstIndex = selected.at(0)?.rubricIndex ?? -1;
      const lastIndex = selected.at(-1)?.rubricIndex ?? -1;
      const contiguous = selected.length > 0 && lastIndex - firstIndex + 1 === selected.length;
      const values = contiguous ? rows.slice(blockStart + firstIndex, blockStart + lastIndex + 1).map((row) => row[7] ?? "") : [];
      const total: ExportCell = contiguous ? sumFormulaOrValue("H", blockStart + firstIndex + 2, values, module.total) : module.total;
      rows.push(["Total do módulo", module.code, module.label, "", "Subtotal do módulo", "", "", total, "", "", ""]);
    }
    return {
      name: `Posto ${index + 1}`,
      columns: ["Tipo de linha", "Código do módulo", "Módulo", "Código da rubrica", "Rubrica", "Base", "Taxa", "Valor (R$)", "Fórmula descritiva", "Referências informadas", "IDs de parâmetros"],
      columnWidths: [22, 18, 34, 24, 42, 24, 16, 20, 72, 46, 34],
      rows,
    };
  });

  const benefits: ExportSheetModel = {
    name: "Aux. VT e VA",
    columns: ["Posto", "Função", "Tarifa VT unitária (R$)", "Viagens por dia", "VT líquido (R$)", "Vale-alimentação bruto (R$)", "Coparticipação (R$)", "Benefícios líquidos (R$)", "Trajeto informado", "Referência coletiva informada"],
    columnWidths: [16, 34, 22, 18, 18, 28, 24, 22, 42, 42],
    rows: (contract?.posts ?? []).map((post) => {
      const sourcePost = input.posts.find((item) => item.id === post.postId);
      const postBenefits = sourcePost?.benefits;
      const benefitModule = post.modules.find((module) => module.code === "M2.3");
      const transport = benefitModule?.rubrics.filter((rubric) => /VT|TRANSPORTE/i.test(`${rubric.code} ${rubric.label}`)) ?? [];
      const net = benefitModule?.rubrics.reduce((sum, rubric) => sum.plus(rubric.value), new Decimal(0)).toFixed(2) ?? "0.00";
      return [
        post.code,
        post.role,
        postBenefits?.transportFare ?? "",
        String(postBenefits?.transportTripsPerDay ?? ""),
        transport.map((rubric) => rubric.value).join("; "),
        postBenefits?.foodAllowance ?? "",
        postBenefits?.employeeCoparticipation ?? "",
        net,
        postBenefits?.transportRoute ?? "",
        postBenefits?.agreementReference ?? "",
      ];
    }),
  };

  const inputs: ExportSheetModel = {
    name: "Aux. Insumos",
    columns: ["Alocação", "Categoria", "Descrição", "Unidade", "Especificação", "Modalidade", "Postos elegíveis", "Quantidade", "Valor unitário (R$)", "Residual unitário (R$)", "Vida útil (meses)", "Reposição (meses)", "Grade/tamanho", "CA informado", "Validade do CA informada", "Fonte do preço", "Data atribuída pela fonte", "Data de conferência pelo usuário", "Fundamento da alocação"],
    columnWidths: [24, 22, 36, 16, 46, 22, 34, 15, 22, 24, 20, 22, 20, 22, 26, 44, 28, 32, 44],
    rows: inputRows(input),
  };

  const parameters: ExportSheetModel = {
    name: "Parâmetros",
    columns: ["Código", "Valor", "Unidade", "Vigência inicial", "Vigência final", "Regime", "Município", "Fonte informada", "Referência legal informada", "Status"],
    columnWidths: [28, 20, 18, 20, 20, 20, 18, 42, 42, 20],
    rows: input.parameters.map((parameter) => [
      parameter.code,
      parameter.value,
      parameter.unit ?? "",
      parameter.effectiveFrom,
      parameter.effectiveTo ?? "",
      parameter.regime ?? input.regime,
      parameter.municipalityId ?? input.contract.municipalityId,
      parameter.source ?? "",
      parameter.legalReference ?? "",
      parameter.status ?? "DRAFT",
    ]),
  };

  const warnings: ExportSheetModel = {
    name: "Alertas",
    columns: ["Severidade", "Código", "Entidade", "Mensagem", "Justificativa no motor"],
    columnWidths: [18, 34, 28, 90, 72],
    rows: [
      ...result.warnings,
      ...(adjustments.renewal?.warnings ?? []),
      ...(adjustments.linkedAccount?.warnings ?? []),
      ...(adjustments.repactuation?.warnings ?? []),
      ...(adjustments.readjustment?.warnings ?? []),
      ...(adjustments.reequilibrium?.warnings ?? []),
      ...(adjustments.taxTransition?.warnings ?? []),
    ]
      .map((warning) => [warning.severity, warning.code, warning.entityId ?? "", warning.message, warning.justification ?? ""]),
  };

  const adjustmentSheets: ExportSheetModel[] = [];
  if (adjustments.renewal) {
    const renewal = adjustments.renewal;
    const baseMonthly = new Decimal(renewal.baseMonthlyTotal);
    const renewedMonthly = new Decimal(renewal.renewedMonthlyTotal);
    const rubricRows: ExportCell[][] = renewal.rubrics.map((rubric, index) => {
      const row = index + 12; // cabeçalho na linha 11; rubricas a partir da linha 12
      return [
        rubric.module,
        rubric.label,
        rubric.baseValue,
        rubric.renewedValue,
        derivedFormula(`D${row}-C${row}`, new Decimal(rubric.renewedValue).minus(rubric.baseValue), rubric.difference),
        derivedFormula(`C${row}-D${row}`, new Decimal(rubric.baseValue).minus(rubric.renewedValue), rubric.economy),
      ];
    });
    adjustmentSheets.push({
      name: `Renovação Ano ${renewal.year}`,
      columns: ["Campo", "Valor", "Base (R$)", "Renovado (R$)", "Diferença (R$)", "Economia (R$)"],
      columnWidths: [38, 30, 20, 22, 22, 22],
      rows: [
        ["Ano projetado", renewal.year],
        ["Total mensal base (R$)", renewal.baseMonthlyTotal],
        ["Total mensal renovado (R$)", renewal.renewedMonthlyTotal],
        ["Diferença mensal (R$)", derivedFormula("B4-B3", renewedMonthly.minus(baseMonthly), renewal.monthlyDifference)],
        ["Economia mensal (R$)", derivedFormula("B3-B4", baseMonthly.minus(renewedMonthly), renewal.monthlyEconomy)],
        ["Total anual base (R$)", derivedFormula("B3*12", baseMonthly.times(12), renewal.baseAnnualTotal)],
        ["Total anual renovado (R$)", derivedFormula("B4*12", renewedMonthly.times(12), renewal.renewedAnnualTotal)],
        ["Economia anual (R$)", derivedFormula("B7-B8", new Decimal(renewal.baseAnnualTotal).minus(renewal.renewedAnnualTotal), renewal.annualEconomy)],
        ["", ""],
        ["Módulo", "Rubrica", "Base (R$)", "Renovado (R$)", "Diferença (R$)", "Economia (R$)"],
        ...rubricRows,
      ],
    });
  }
  if (adjustments.linkedAccount) {
    const linked = adjustments.linkedAccount;
    adjustmentSheets.push({
      name: "Conta Vinculada",
      columns: ["Posto", "Código", "Empregados", "Remuneração M1 (R$)", "13º (R$)", "Férias + 1/3 (R$)", "Multa FGTS (R$)", "Taxa efetiva M2.2", "Incidência M2.2 (R$)", "Retenção mensal/empregado (R$)", "Retenção mensal contrato (R$)", "Retenção anual contrato (R$)"],
      columnWidths: [16, 18, 15, 22, 16, 22, 18, 20, 24, 30, 28, 28],
      rows: linked.posts.map((post, index) => {
        const row = index + 2;
        const incidence = derivedFormula(`ROUND((E${row}+F${row})*H${row},2)`, new Decimal(post.thirteenthSalary).plus(post.vacationPlusThird).times(post.module22EffectiveRate), post.module22Incidence);
        const perEmployee = derivedFormula(`E${row}+F${row}+G${row}+I${row}`, new Decimal(post.thirteenthSalary).plus(post.vacationPlusThird).plus(post.fgtsTerminationFine).plus(post.module22Incidence), post.monthlyRetentionPerEmployee);
        const contractRetention = derivedFormula(`ROUND(J${row}*C${row},2)`, new Decimal(post.monthlyRetentionPerEmployee).times(post.employees), post.monthlyRetentionContract);
        const annualRetention = derivedFormula(`ROUND(K${row}*12,2)`, new Decimal(post.monthlyRetentionContract).times(12), post.annualRetentionContract);
        return [post.postId, post.code, post.employees, post.remuneration, post.thirteenthSalary, post.vacationPlusThird, post.fgtsTerminationFine, post.module22EffectiveRate, incidence, perEmployee, contractRetention, annualRetention];
      }),
    });
  }
  if (adjustments.repactuation) {
    const repactuation = adjustments.repactuation;
    const months = repactuation.retroactiveMonths;
    const postRows: ExportCell[][] = repactuation.posts.map((post, index) => {
      const row = index + 3; // linha 2 = meses retroativos; postos a partir da linha 3
      const difference = new Decimal(post.revisedMonthly).minus(post.currentMonthly);
      return [
        post.postId,
        post.code,
        post.currentMonthly,
        post.revisedMonthly,
        derivedFormula(`D${row}-C${row}`, difference, post.monthlyDifference),
        derivedFormula(`ROUND(E${row}*$F$2,2)`, difference.times(months), post.retroactiveDifference),
      ];
    });
    const totalRow: ExportCell[] = ["TOTAL", "", repactuation.currentMonthlyTotal, repactuation.revisedMonthlyTotal, repactuation.monthlyDifference, repactuation.retroactiveDifference];
    if (postRows.length) {
      const firstRow = 3;
      totalRow[2] = sumFormula("C", firstRow, postRows.map((row) => row[2] ?? ""), repactuation.currentMonthlyTotal);
      totalRow[3] = sumFormula("D", firstRow, postRows.map((row) => row[3] ?? ""), repactuation.revisedMonthlyTotal);
      totalRow[4] = sumFormula("E", firstRow, postRows.map((row) => row[4] ?? ""), repactuation.monthlyDifference);
      totalRow[5] = sumFormula("F", firstRow, postRows.map((row) => row[5] ?? ""), repactuation.retroactiveDifference);
    }
    adjustmentSheets.push({
      name: "Repactuação",
      columns: ["Posto", "Código", "Vigente mensal (R$)", "Revisado mensal (R$)", "Diferença mensal (R$)", "Retroativo (R$)"],
      columnWidths: [16, 18, 24, 24, 24, 22],
      rows: [
        ["Meses retroativos", "", "", "", "", months],
        ...postRows,
        totalRow,
      ],
    });
  }
  if (adjustments.readjustment) {
    const readjustment = adjustments.readjustment;
    const currentTotal = new Decimal(readjustment.currentMonthlyTotal);
    const readjustedTotal = new Decimal(readjustment.readjustedMonthlyTotal);
    const difference = readjustedTotal.minus(currentTotal);
    const firstPostRow = 16; // linhas 2-13 resumo, 14 em branco, 15 cabeçalho da grade, 16+ postos
    const postRows: ExportCell[][] = readjustment.posts.map((post, index) => {
      const row = firstPostRow + index;
      const postDiff = new Decimal(post.readjustedMonthly).minus(post.currentMonthly);
      return [
        post.postId,
        post.code,
        post.currentMonthly,
        post.readjustedMonthly,
        derivedFormula(`D${row}-C${row}`, postDiff, post.monthlyDifference),
        derivedFormula(`ROUND(E${row}*$B$8,2)`, postDiff.times(readjustment.retroactiveMonths), post.retroactiveDifference),
      ];
    });
    const totalRow: ExportCell[] = [
      "TOTAL",
      "",
      readjustment.currentMonthlyTotal,
      readjustment.readjustedMonthlyTotal,
      readjustment.monthlyDifference,
      readjustment.retroactiveDifference,
    ];
    if (postRows.length) {
      totalRow[2] = sumFormulaOrValue("C", firstPostRow, postRows.map((row) => row[2] ?? ""), readjustment.currentMonthlyTotal);
      totalRow[3] = sumFormulaOrValue("D", firstPostRow, postRows.map((row) => row[3] ?? ""), readjustment.readjustedMonthlyTotal);
      totalRow[4] = sumFormulaOrValue("E", firstPostRow, postRows.map((row) => row[4] ?? ""), readjustment.monthlyDifference);
      totalRow[5] = sumFormulaOrValue("F", firstPostRow, postRows.map((row) => row[5] ?? ""), readjustment.retroactiveDifference);
    }
    const columns = ["Posto", "Código", "Vigente mensal (R$)", "Reajustado mensal (R$)", "Diferença mensal (R$)", "Retroativo (R$)"];
    adjustmentSheets.push({
      name: "Reajuste",
      columns,
      columnWidths: [34, 24, 24, 24, 24, 22],
      rows: [
        ["Índice", readjustment.indexName, "", "", "", ""],
        ["Taxa do índice", readjustment.indexRate, "", "", "", ""],
        ["Data-base", readjustment.baseDate, "", "", "", ""],
        ["Data de aplicação", readjustment.applicationDate, "", "", "", ""],
        ["Interregno (meses)", readjustment.monthsBetween, "", "", "", ""],
        ["Aplicado à mão de obra", readjustment.applyToLabor ? "Sim (atenção: bis in idem)" : "Não (somente insumos M5 + BDI)", "", "", "", ""],
        ["Meses retroativos", readjustment.retroactiveMonths, "", "", "", ""],
        ["Valor mensal vigente (R$)", readjustment.currentMonthlyTotal, "", "", "", ""],
        ["Valor mensal reajustado (R$)", readjustment.readjustedMonthlyTotal, "", "", "", ""],
        ["Diferença mensal (R$)", derivedFormula("B10-B9", difference, readjustment.monthlyDifference), "", "", "", ""],
        ["Retroativo estimado (R$)", derivedFormula("ROUND(B11*B8,2)", difference.times(readjustment.retroactiveMonths), readjustment.retroactiveDifference), "", "", "", ""],
        ["Diferença anual (R$)", derivedFormula("ROUND(B11*12,2)", difference.times(12), readjustment.annualDifference), "", "", "", ""],
        ["", "", "", "", "", ""],
        columns,
        ...postRows,
        totalRow,
      ],
    });
  }
  if (adjustments.reequilibrium) {
    const reequilibrium = adjustments.reequilibrium;
    const currentTotal = new Decimal(reequilibrium.currentMonthlyTotal);
    const revisedTotal = new Decimal(reequilibrium.revisedMonthlyTotal);
    const difference = revisedTotal.minus(currentTotal);
    const firstPostRow = 14; // linhas 2-11 resumo, 12 em branco, 13 cabeçalho da grade, 14+ postos
    const postRows: ExportCell[][] = reequilibrium.posts.map((post, index) => {
      const row = firstPostRow + index;
      const postDiff = new Decimal(post.revisedMonthly).minus(post.currentMonthly);
      return [
        post.postId,
        post.code,
        post.currentMonthly,
        post.revisedMonthly,
        derivedFormula(`D${row}-C${row}`, postDiff, post.monthlyDifference),
        derivedFormula(`ROUND(E${row}*$B$7,2)`, postDiff.times(reequilibrium.retroactiveMonths), post.retroactiveDifference),
      ];
    });
    const totalRow: ExportCell[] = [
      "TOTAL",
      "",
      reequilibrium.currentMonthlyTotal,
      reequilibrium.revisedMonthlyTotal,
      reequilibrium.monthlyDifference,
      reequilibrium.retroactiveDifference,
    ];
    if (postRows.length) {
      totalRow[2] = sumFormulaOrValue("C", firstPostRow, postRows.map((row) => row[2] ?? ""), reequilibrium.currentMonthlyTotal);
      totalRow[3] = sumFormulaOrValue("D", firstPostRow, postRows.map((row) => row[3] ?? ""), reequilibrium.revisedMonthlyTotal);
      totalRow[4] = sumFormulaOrValue("E", firstPostRow, postRows.map((row) => row[4] ?? ""), reequilibrium.monthlyDifference);
      totalRow[5] = sumFormulaOrValue("F", firstPostRow, postRows.map((row) => row[5] ?? ""), reequilibrium.retroactiveDifference);
    }
    const columns = ["Posto", "Código", "Vigente mensal (R$)", "Revisado mensal (R$)", "Diferença mensal (R$)", "Retroativo (R$)"];
    adjustmentSheets.push({
      name: "Reequilíbrio",
      columns,
      columnWidths: [34, 24, 24, 24, 24, 22],
      rows: [
        ["Causa informada", reequilibrium.cause, "", "", "", ""],
        ["Variação de mão de obra", reequilibrium.laborVariation, "", "", "", ""],
        ["Variação de benefícios", reequilibrium.benefitsVariation, "", "", "", ""],
        ["Variação de insumos", reequilibrium.inputsVariation, "", "", "", ""],
        ["Justificativa / memória", reequilibrium.justification, "", "", "", ""],
        ["Meses retroativos", reequilibrium.retroactiveMonths, "", "", "", ""],
        ["Valor mensal vigente (R$)", reequilibrium.currentMonthlyTotal, "", "", "", ""],
        ["Valor mensal revisado (R$)", reequilibrium.revisedMonthlyTotal, "", "", "", ""],
        ["Diferença mensal (R$)", derivedFormula("B9-B8", difference, reequilibrium.monthlyDifference), "", "", "", ""],
        ["Retroativo estimado (R$)", derivedFormula("ROUND(B10*B7,2)", difference.times(reequilibrium.retroactiveMonths), reequilibrium.retroactiveDifference), "", "", "", ""],
        ["", "", "", "", "", ""],
        columns,
        ...postRows,
        totalRow,
      ],
    });
  }
  if (adjustments.taxTransition) {
    const transition = adjustments.taxTransition;
    const postRows: ExportCell[][] = transition.posts.map((post, index) => {
      const row = index + 12; // premissas 2-6, global 7, composição 8-9, créditos 10-11
      const current = new Decimal(post.currentMonthly);
      const simulated = new Decimal(post.simulatedMonthly);
      const difference = simulated.minus(current);
      return [
        "Posto",
        post.code,
        "Total mensal e anual",
        post.currentMonthly,
        post.simulatedMonthly,
        derivedFormula(`E${row}-D${row}`, difference, post.monthlyDifference),
        post.monthlyChangePercent === null ? "" : derivedFormula(`ROUND((E${row}-D${row})/D${row}*100,2)`, difference.div(current).times(100), post.monthlyChangePercent),
        derivedFormula(`F${row}*12`, new Decimal(post.monthlyDifference).times(12), post.annualDifference),
        post.annualChangePercent === null ? "" : derivedFormula(`ROUND(H${row}/(D${row}*12)*100,2)`, new Decimal(post.annualDifference).div(current.times(12)).times(100), post.annualChangePercent),
      ];
    });
    const currentTotal = new Decimal(transition.currentMonthlyTotal);
    const simulatedTotal = new Decimal(transition.simulatedMonthlyTotal);
    const totalDifference = simulatedTotal.minus(currentTotal);
    const currentTotalCell: ExportCell = postRows.length
      ? sumFormula("D", 12, postRows.map((row) => row[3] ?? ""), transition.currentMonthlyTotal)
      : transition.currentMonthlyTotal;
    const simulatedTotalCell: ExportCell = postRows.length
      ? sumFormula("E", 12, postRows.map((row) => row[4] ?? ""), transition.simulatedMonthlyTotal)
      : transition.simulatedMonthlyTotal;
    const totalLabor = new Decimal(transition.laborMonthlyTotal);
    const totalInputs = new Decimal(transition.inputsMonthlyTotal);
    const directTotal = totalLabor.plus(totalInputs);
    adjustmentSheets.push({
      name: "Revisão Tributária",
      columns: ["Escopo", "Posto", "Indicador", "Atual/mês (R$)", "Simulado/mês (R$)", "Variação/mês (R$)", "Variação/mês (%)", "Variação/ano (R$)", "Variação/ano (%)"],
      columnWidths: [20, 18, 42, 22, 24, 24, 22, 24, 22],
      rows: [
        ["Premissa", "", "Alíquota alvo CBS/IBS", "", transition.targetRate],
        ["Premissa", "", "CBS/IBS incluído na base de cálculo do ISS", "", transition.includeInIssBase ? "Sim" : "Não"],
        ["Premissa", "", "Regime tributário atual", "", `${transition.currentRegime}${transition.hybridRegime ? " · híbrido" : ""}`],
        ["Premissa", "", "Insumos elegíveis estimados (%)", "", transition.creditableInputShare],
        ["Premissa", "", "Crédito efetivo estimado (%)", "", transition.effectiveCreditRate],
        ["Global", "Contrato", "Total mensal e anual", currentTotalCell, simulatedTotalCell,
          derivedFormula("E7-D7", totalDifference, transition.monthlyDifference),
          transition.monthlyChangePercent === null ? "" : derivedFormula("ROUND((E7-D7)/D7*100,2)", totalDifference.div(currentTotal).times(100), transition.monthlyChangePercent),
          derivedFormula("F7*12", new Decimal(transition.monthlyDifference).times(12), transition.annualDifference),
          transition.annualChangePercent === null ? "" : derivedFormula("ROUND(H7/(D7*12)*100,2)", new Decimal(transition.annualDifference).div(currentTotal.times(12)).times(100), transition.annualChangePercent)],
        ["Composição", "Contrato", "Mão de obra (R$ / peso %)", transition.laborMonthlyTotal, "", "", directTotal.isZero() ? "" : derivedFormula("ROUND(D8/(D8+D9)*100,2)", totalLabor.div(directTotal).times(100), transition.laborSharePercent), "", ""],
        ["Composição", "Contrato", "Insumos (R$ / peso %)", transition.inputsMonthlyTotal, "", "", directTotal.isZero() ? "" : derivedFormula("ROUND(D9/(D8+D9)*100,2)", totalInputs.div(directTotal).times(100), transition.inputsSharePercent), "", ""],
        ["Créditos", "Contrato", "Insumos elegíveis estimados (R$)", derivedFormula("ROUND(D9*E5,2)", totalInputs.times(transition.creditableInputShare), transition.creditableInputsMonthly)],
        ["Créditos", "Contrato", "Crédito tributário efetivo estimado (R$)", transition.effectiveCreditMonthly],
        ...postRows,
        ...transition.warnings.map((warning) => ["Alerta", "", warning.code, "", warning.message]),
      ],
    });
  }

  return {
    filename: `planilhagov-demo-${input.referenceDate}.xlsx`,
    title: "PlanilhaGov · Formação de preços",
    disclaimer: DISCLAIMER,
    engineVersion: result.engineVersion,
    parameterSnapshotId: result.parameterSnapshotId,
    ...(normalizedOrgHeader ? { orgHeader: normalizedOrgHeader } : {}),
    sheets: [summary, posts, memory, ...postSheets, benefits, inputs, parameters, warnings, ...adjustmentSheets],
  };
}
