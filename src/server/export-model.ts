import { Decimal } from "../../dist/src/engine/decimal.js";
import type { CalculationInput, CalculationResult, InputItem, LinkedAccountResult, ReadjustmentResult, RepactuationResult, RenewalProjection, SemDemoCalculationResult, TaxTransitionProjection } from "@/engine/types";

export type ExportCell = string | number | boolean | null;

export type ExportSheetModel = {
  name: string;
  columns: string[];
  rows: ExportCell[][];
  columnWidths: number[];
};

export type ExportWorkbookModel = {
  filename: string;
  title: string;
  disclaimer: string;
  engineVersion: string;
  parameterSnapshotId: string;
  sheets: ExportSheetModel[];
};

export type ExportAdjustments = {
  renewal?: RenewalProjection;
  linkedAccount?: LinkedAccountResult;
  repactuation?: RepactuationResult;
  readjustment?: ReadjustmentResult;
  taxTransition?: TaxTransitionProjection;
};

const DISCLAIMER = "AMBIENTE DEMONSTRATIVO · Valores e parâmetros não homologados. Confira as fontes e revise os cálculos antes de qualquer uso.";

function rateLabel(input: CalculationInput): string {
  switch (input.taxProfile.type) {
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

export function buildExportWorkbookModel(input: CalculationInput, result: CalculationResult, adjustments: ExportAdjustments = {}): ExportWorkbookModel {
  const contract = result.contracts[0];
  const monthly = contract?.totalMonthly ?? "0.00";
  const global = new Decimal(monthly).times(input.contract.durationMonths).toFixed(2);
  const profile = rateLabel(input);
  const summary: ExportSheetModel = {
    name: "Resumo Geral",
    columns: ["Campo", "Valor"],
    columnWidths: [34, 72],
    rows: [
      ["PLANILHAGOV · FORMAÇÃO DE PREÇOS", ""],
      ["Classificação", DISCLAIMER],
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
      [`Valor global estimado · ${input.contract.durationMonths} meses (R$)`, global],
      ["", ""],
      ["CONSOLIDAÇÃO POR MÓDULO", ""],
      ...((contract?.modules ?? []).map((module) => [`${module.code} · ${module.label}`, module.total])),
    ],
  };

  const posts: ExportSheetModel = {
    name: "Postos",
    columns: ["Código", "Função", "Quantidade", "Fator de cobertura", "Custo unitário do resultado (R$)", "Custo por posto (R$)", "Custo contratual (R$)"],
    columnWidths: [18, 38, 14, 20, 28, 24, 24],
    rows: (contract?.posts ?? []).map((post) => [post.code, post.role, post.quantity, post.coverageFactor, post.employeeCost, post.costPerPost, post.contractCost]),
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

  const postSheets: ExportSheetModel[] = (contract?.posts ?? []).map((post, index) => ({
    name: `Posto ${index + 1}`,
    columns: ["Tipo de linha", "Código do módulo", "Módulo", "Código da rubrica", "Rubrica", "Base", "Taxa", "Valor (R$)", "Fórmula descritiva", "Referências informadas", "IDs de parâmetros"],
    columnWidths: [22, 18, 34, 24, 42, 24, 16, 20, 72, 46, 34],
    rows: post.modules.flatMap((module) => [
      ...module.rubrics.map((rubric) => [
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
      ]),
      ["Total do módulo", module.code, module.label, "", "Subtotal do módulo", "", "", module.total, "", "", ""],
    ]),
  }));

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
    rows: [...result.warnings, ...(adjustments.renewal?.warnings ?? []), ...(adjustments.linkedAccount?.warnings ?? []), ...(adjustments.repactuation?.warnings ?? []), ...(adjustments.readjustment?.warnings ?? []), ...(adjustments.taxTransition?.warnings ?? [])]
      .map((warning) => [warning.severity, warning.code, warning.entityId ?? "", warning.message, warning.justification ?? ""]),
  };

  const adjustmentSheets: ExportSheetModel[] = [];
  if (adjustments.renewal) {
    const renewal = adjustments.renewal;
    adjustmentSheets.push({
      name: `Renovação Ano ${renewal.year}`,
      columns: ["Campo", "Valor", "Base (R$)", "Renovado (R$)", "Diferença (R$)", "Economia (R$)"],
      columnWidths: [38, 30, 20, 22, 22, 22],
      rows: [
        ["Ano projetado", renewal.year],
        ["Total mensal base (R$)", renewal.baseMonthlyTotal],
        ["Total mensal renovado (R$)", renewal.renewedMonthlyTotal],
        ["Diferença mensal (R$)", renewal.monthlyDifference],
        ["Economia mensal (R$)", renewal.monthlyEconomy],
        ["Total anual base (R$)", renewal.baseAnnualTotal],
        ["Total anual renovado (R$)", renewal.renewedAnnualTotal],
        ["Economia anual (R$)", renewal.annualEconomy],
        ["", ""],
        ["Módulo", "Rubrica", "Base (R$)", "Renovado (R$)", "Diferença (R$)", "Economia (R$)"],
        ...renewal.rubrics.map((rubric) => [rubric.module, rubric.label, rubric.baseValue, rubric.renewedValue, rubric.difference, rubric.economy]),
      ],
    });
  }
  if (adjustments.linkedAccount) {
    const linked = adjustments.linkedAccount;
    adjustmentSheets.push({
      name: "Conta Vinculada",
      columns: ["Posto", "Código", "Empregados", "Remuneração M1 (R$)", "13º (R$)", "Férias + 1/3 (R$)", "Multa FGTS (R$)", "Taxa efetiva M2.2", "Incidência M2.2 (R$)", "Retenção mensal/empregado (R$)", "Retenção mensal contrato (R$)", "Retenção anual contrato (R$)"],
      columnWidths: [16, 18, 15, 22, 16, 22, 18, 20, 24, 30, 28, 28],
      rows: linked.posts.map((post) => [post.postId, post.code, post.employees, post.remuneration, post.thirteenthSalary, post.vacationPlusThird, post.fgtsTerminationFine, post.module22EffectiveRate, post.module22Incidence, post.monthlyRetentionPerEmployee, post.monthlyRetentionContract, post.annualRetentionContract]),
    });
  }
  if (adjustments.repactuation) {
    const repactuation = adjustments.repactuation;
    adjustmentSheets.push({
      name: "Repactuação",
      columns: ["Posto", "Código", "Vigente mensal (R$)", "Revisado mensal (R$)", "Diferença mensal (R$)", "Retroativo (R$)"],
      columnWidths: [16, 18, 24, 24, 24, 22],
      rows: [
        ["Meses retroativos", "", "", "", "", repactuation.retroactiveMonths],
        ...repactuation.posts.map((post) => [post.postId, post.code, post.currentMonthly, post.revisedMonthly, post.monthlyDifference, post.retroactiveDifference]),
        ["TOTAL", "", repactuation.currentMonthlyTotal, repactuation.revisedMonthlyTotal, repactuation.monthlyDifference, repactuation.retroactiveDifference],
      ],
    });
  }
  if (adjustments.readjustment) {
    const readjustment = adjustments.readjustment;
    adjustmentSheets.push({
      name: "Reajuste",
      columns: ["Escopo", "Posto", "Premissa", "Atual mensal (R$)", "Reajustado mensal (R$)", "Variação mensal (R$)", "Variação anual (R$)", "Retroativo (R$)"],
      columnWidths: [18, 18, 42, 22, 26, 24, 24, 22],
      rows: [
        ["Premissa", "", "Índice informado (%)", new Decimal(readjustment.indexRate).times(100).toFixed(4)],
        ["Premissa", "", "Base aplicada", readjustment.base ?? "Não selecionada"],
        ["Premissa", "", "Meses retroativos", readjustment.retroactiveMonths],
        ["Contrato", "Total", "Variação total", readjustment.currentMonthlyTotal, readjustment.adjustedMonthlyTotal, readjustment.monthlyDifference, readjustment.annualDifference, readjustment.retroactiveDifference],
        ...readjustment.posts.map((post) => ["Posto", post.code, "Variação por posto", post.currentMonthly, post.adjustedMonthly, post.monthlyDifference, "", post.retroactiveDifference]),
        ...readjustment.warnings.map((warning) => ["Alerta", "", warning.code, "", warning.message]),
      ],
    });
  }
  if (adjustments.taxTransition) {
    const transition = adjustments.taxTransition;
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
        ["Global", "Contrato", "Total mensal e anual", transition.currentMonthlyTotal, transition.simulatedMonthlyTotal, transition.monthlyDifference, transition.monthlyChangePercent ?? "", transition.annualDifference, transition.annualChangePercent ?? ""],
        ["Composição", "Contrato", "Mão de obra (R$ / peso %)", transition.laborMonthlyTotal, "", "", transition.laborSharePercent, "", ""],
        ["Composição", "Contrato", "Insumos (R$ / peso %)", transition.inputsMonthlyTotal, "", "", transition.inputsSharePercent, "", ""],
        ["Créditos", "Contrato", "Insumos elegíveis estimados (R$)", transition.creditableInputsMonthly],
        ["Créditos", "Contrato", "Crédito tributário efetivo estimado (R$)", transition.effectiveCreditMonthly],
        ...transition.posts.map((post) => ["Posto", post.code, "Total mensal e anual", post.currentMonthly, post.simulatedMonthly, post.monthlyDifference, post.monthlyChangePercent ?? "", post.annualDifference, post.annualChangePercent ?? ""]),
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
    sheets: [summary, posts, memory, ...postSheets, benefits, inputs, parameters, warnings, ...adjustmentSheets],
  };
}

/** Standalone workbook for the deliberately limited SEM_DEMO composition. */
export function buildSemDemoExportWorkbookModel(input: { calculationId: string; referenceDate: string; durationMonths: number }, result: SemDemoCalculationResult): ExportWorkbookModel {
  const summary: ExportSheetModel = {
    name: "Resumo SEM_DEMO",
    columns: ["Campo", "Valor"],
    columnWidths: [44, 80],
    rows: [
      ["PLANILHAGOV · COMPOSIÇÃO DIRETA SEM_DEMO", ""],
      ["Classificação", "Estimativa orientativa. Não calcula mão de obra, encargos, BDI, tributos ou outras parcelas não informadas."],
      ["Identificador da simulação", input.calculationId],
      ["Data de referência", input.referenceDate],
      ["Prazo do contrato (meses)", input.durationMonths],
      ["Regime", "SEM_DEMO"],
      ["Situação do cálculo", result.status],
      ["Versão do motor", result.engineVersion],
      ["Custo mensal direto (R$)", result.directMonthlyTotal],
      ["Custo mensal estimado (R$)", result.monthlyTotal],
      ["Total direto no prazo (R$)", result.contractTotal],
      ["", ""],
      ["Severidade", "Código", "Entidade", "Alerta"],
      ...result.warnings.map((warning) => [warning.severity, warning.code, warning.entityId ?? "", warning.message]),
    ],
  };
  const items: ExportSheetModel = {
    name: "Itens SEM_DEMO",
    columns: ["Identificador", "Descrição", "Unidade", "Quantidade mensal", "Preço unitário (R$)", "Custo mensal direto (R$)", "Fonte do preço"],
    columnWidths: [24, 48, 20, 22, 24, 28, 56],
    rows: [
      ...result.items.map((item) => [item.id, item.description, item.unit, item.monthlyQuantity, item.unitPrice, item.directMonthlyCost, item.priceSource ?? ""]),
      ["TOTAL", "", "", "", "", result.directMonthlyTotal, ""],
    ],
  };
  return {
    filename: `planilhagov-sem-demo-${input.referenceDate}.xlsx`,
    title: "PlanilhaGov · Composição direta SEM_DEMO",
    disclaimer: "ESTIMATIVA ORIENTATIVA · Soma apenas quantidade mensal × preço unitário informado. Não calcula módulos de mão de obra, encargos, BDI, tributos ou parcelas não fornecidas.",
    engineVersion: result.engineVersion,
    parameterSnapshotId: "sem-demo-no-parameter-snapshot",
    sheets: [summary, items],
  };
}
