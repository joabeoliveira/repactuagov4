import { Decimal } from "../../dist/src/engine/decimal.js";
import type { ServicePlanInput, ServicePlanResult, ServiceReadjustmentResult, ServiceReequilibriumResult, ServiceRenewalResult } from "@/engine/types";
import type { ExportCell, ExportSheetModel, ExportWorkbookModel } from "./export-model";
import { derivedFormula, rateLabel, sumFormula } from "./export-model";

const DISCLAIMER = "AMBIENTE DEMONSTRATIVO · Valores e parâmetros não homologados. Confira as fontes e revise os cálculos antes de qualquer uso.";

const UNIT_LABELS: Record<string, string> = { HORA_TECNICA: "Hora técnica", M2: "m²", CHAMADO: "Chamado", UNIDADE: "Unidade", KM: "Km" };

export type ServiceExportAdjustments = {
  readjustment?: ServiceReadjustmentResult;
  reequilibrium?: ServiceReequilibriumResult;
  renewal?: ServiceRenewalResult;
};

const ITEM_COLUMNS = ["ITEM", "Descrição", "Custo unitário atual (R$)", "Custo unitário ajustado (R$)", "Custo mensal atual (R$)", "Custo mensal ajustado (R$)", "Diferença mensal (R$)"];
const ITEM_WIDTHS = [28, 46, 24, 26, 24, 26, 22];

/**
 * Workbook do regime Sem DEMO: itens de serviço, BDI do Módulo 6, parâmetros e
 * alertas. Mesmo formato de abas do workbook DEMO, sem postos e insumos.
 */
export function buildServiceExportWorkbookModel(input: ServicePlanInput, result: ServicePlanResult, adjustments: ServiceExportAdjustments = {}): ExportWorkbookModel {
  const monthly = result.totalMonthly;
  const global = new Decimal(monthly).times(input.contract.durationMonths).toFixed(2);
  const profile = rateLabel(input.taxProfile);

  const summary: ExportSheetModel = {
    name: "Resumo Geral",
    columns: ["Campo", "Valor"],
    columnWidths: [34, 72],
    rows: [
      ["PLANILHAGOV · FORMAÇÃO DE PREÇOS · SEM DEMO", ""],
      ["Classificação", DISCLAIMER],
      ["Identificador da simulação", input.calculationId],
      ["Data de referência", input.referenceDate],
      ["Município (código informado)", input.contract.municipalityId],
      ["Regime", "SEM_DEMO"],
      ["Perfil tributário", profile],
      ["Prazo do contrato (meses)", input.contract.durationMonths],
      ["Dias úteis mensais considerados", String(input.contract.workingDaysPerMonth)],
      ["Situação do cálculo", result.status],
      ["Versão do motor", result.engineVersion],
      ["Custo direto mensal (R$)", result.directSubtotal],
      ["Valor mensal total (R$)", monthly],
      // B15 = B14 (valor mensal, linha 14) × B9 (prazo em meses, linha 9)
      [`Valor global estimado · ${input.contract.durationMonths} meses (R$)`, derivedFormula("B14*B9", new Decimal(monthly).times(input.contract.durationMonths), global)],
      ["", ""],
      ["CONSOLIDAÇÃO POR MÓDULO", ""],
      ...result.modules.map((module) => [`${module.code} · ${module.label}`, module.total]),
    ],
  };

  const itemRows: ExportCell[][] = result.items.map((item, index) => {
    const row = index + 2;
    return [
      item.code,
      item.description,
      UNIT_LABELS[item.unit] ?? item.unit,
      item.monthlyQuantity,
      item.directUnitCost,
      derivedFormula(`ROUND(D${row}*E${row},2)`, new Decimal(item.monthlyQuantity).times(item.directUnitCost), item.directMonthlyCost),
    ];
  });
  const totalRow: ExportCell[] = ["TOTAL", "", "", "", "", result.directSubtotal];
  if (itemRows.length) {
    totalRow[5] = sumFormula("F", 2, itemRows.map((row) => row[5] ?? ""), result.directSubtotal);
  }
  const items: ExportSheetModel = {
    name: "Itens de Serviço",
    columns: ["Código", "Descrição", "Unidade", "Quantidade mensal", "Custo direto unitário (R$)", "Custo mensal (R$)"],
    columnWidths: [16, 52, 18, 20, 26, 26],
    rows: [...itemRows, totalRow],
  };

  const m6 = result.modules.find((module) => module.code === "M6");
  const bdi: ExportSheetModel = {
    name: "Memória BDI (M6)",
    columns: ["Módulo", "Código da rubrica", "Rubrica", "Base (R$)", "Taxa", "Valor (R$)", "Fórmula descritiva", "IDs de parâmetros"],
    columnWidths: [16, 26, 42, 20, 14, 20, 64, 30],
    rows: (m6?.rubrics ?? []).map((rubric, index) => {
      const row = index + 2;
      const hasRate = rubric.rate !== undefined && rubric.rate.trim() !== "" && Number.isFinite(Number(rubric.rate));
      const value = hasRate
        ? derivedFormula(`ROUND(D${row}*E${row},2)`, new Decimal(rubric.base).times(rubric.rate ?? "0"), rubric.value)
        : rubric.value;
      return [
        "M6", rubric.code, rubric.label, rubric.base, rubric.rate ?? "", value, rubric.formula, rubric.parameterIds.join("; "),
      ];
    }),
  };

  const parameters: ExportSheetModel = {
    name: "Parâmetros",
    columns: ["Código", "Valor", "Unidade", "Vigência inicial", "Vigência final", "Regime", "Município", "Fonte informada", "Referência legal informada", "Status"],
    columnWidths: [28, 20, 18, 20, 20, 20, 18, 42, 42, 20],
    rows: input.parameters.map((parameter) => [
      parameter.code, parameter.value, parameter.unit ?? "", parameter.effectiveFrom, parameter.effectiveTo ?? "",
      parameter.regime ?? "SEM_DEMO", parameter.municipalityId ?? input.contract.municipalityId,
      parameter.source ?? "", parameter.legalReference ?? "", parameter.status ?? "DRAFT",
    ]),
  };

  const warnings: ExportSheetModel = {
    name: "Alertas",
    columns: ["Severidade", "Código", "Entidade", "Mensagem", "Justificativa no motor"],
    columnWidths: [18, 34, 28, 90, 72],
    rows: result.warnings.map((warning) => [warning.severity, warning.code, warning.entityId ?? "", warning.message, warning.justification ?? ""]),
  };

  const adjustmentSheets: ExportSheetModel[] = [];
  if (adjustments.readjustment) {
    const readjustment = adjustments.readjustment;
    const currentTotal = new Decimal(readjustment.currentMonthlyTotal);
    const readjustedTotal = new Decimal(readjustment.readjustedMonthlyTotal);
    const difference = readjustedTotal.minus(currentTotal);
    const itemRows: ExportCell[][] = readjustment.items.map((item, index) => {
      const row = index + 15; // resumo (linhas 2-12), cabeçalho (14), itens a partir da 15
      const currentUnit = new Decimal(item.currentUnitCost);
      return [
        item.code,
        item.description,
        item.currentUnitCost,
        derivedFormula(`ROUND(C${row}*(1+$B$3),2)`, currentUnit.times(new Decimal(1).plus(readjustment.indexRate)), item.adjustedUnitCost),
        item.currentMonthly,
        item.adjustedMonthly,
        derivedFormula(`F${row}-E${row}`, new Decimal(item.adjustedMonthly).minus(item.currentMonthly), item.monthlyDifference),
      ];
    });
    adjustmentSheets.push({
      name: "Reajuste",
      columns: ITEM_COLUMNS,
      columnWidths: ITEM_WIDTHS,
      rows: [
        ["Índice", readjustment.indexName],
        ["Taxa do índice", readjustment.indexRate],
        ["Data-base", readjustment.baseDate],
        ["Data de aplicação", readjustment.applicationDate],
        ["Meses entre a data-base e a aplicação", readjustment.monthsBetween],
        ["Meses retroativos", readjustment.retroactiveMonths],
        ["Valor mensal atual (R$)", readjustment.currentMonthlyTotal],
        ["Valor mensal reajustado (R$)", readjustment.readjustedMonthlyTotal],
        ["Diferença mensal (R$)", derivedFormula("B9-B8", difference, readjustment.monthlyDifference)],
        ["Retroativo (R$)", derivedFormula("ROUND(B10*B7,2)", difference.times(readjustment.retroactiveMonths), readjustment.retroactiveDifference)],
        ["Diferença anual (R$)", derivedFormula("ROUND(B10*12,2)", difference.times(12), readjustment.annualDifference)],
        ["", ""],
        ITEM_COLUMNS,
        ...itemRows,
      ],
    });
  }
  if (adjustments.reequilibrium) {
    const reequilibrium = adjustments.reequilibrium;
    const currentTotal = new Decimal(reequilibrium.currentMonthlyTotal);
    const revisedTotal = new Decimal(reequilibrium.revisedMonthlyTotal);
    const difference = revisedTotal.minus(currentTotal);
    const itemRows: ExportCell[][] = reequilibrium.items.map((item, index) => {
      const row = index + 13; // resumo (linhas 2-10), cabeçalho (12), itens a partir da 13
      const currentUnit = new Decimal(item.currentUnitCost);
      return [
        item.code,
        item.description,
        item.currentUnitCost,
        derivedFormula(`ROUND(C${row}*(1+$B$2),2)`, currentUnit.times(new Decimal(1).plus(reequilibrium.variation)), item.adjustedUnitCost),
        item.currentMonthly,
        item.adjustedMonthly,
        derivedFormula(`F${row}-E${row}`, new Decimal(item.adjustedMonthly).minus(item.currentMonthly), item.monthlyDifference),
      ];
    });
    adjustmentSheets.push({
      name: "Reequilíbrio",
      columns: ITEM_COLUMNS,
      columnWidths: ITEM_WIDTHS,
      rows: [
        ["Variação do custo direto", reequilibrium.variation],
        ["Causa", reequilibrium.cause],
        ["Memória / justificativa", reequilibrium.justification],
        ["Meses retroativos", reequilibrium.retroactiveMonths],
        ["Valor mensal atual (R$)", reequilibrium.currentMonthlyTotal],
        ["Valor mensal revisado (R$)", reequilibrium.revisedMonthlyTotal],
        ["Diferença mensal (R$)", derivedFormula("B7-B6", difference, reequilibrium.monthlyDifference)],
        ["Retroativo (R$)", derivedFormula("ROUND(B8*B5,2)", difference.times(reequilibrium.retroactiveMonths), reequilibrium.retroactiveDifference)],
        ["Diferença anual (R$)", derivedFormula("ROUND(B8*12,2)", difference.times(12), reequilibrium.annualDifference)],
        ["", ""],
        ITEM_COLUMNS,
        ...itemRows,
      ],
    });
  }

  if (adjustments.renewal) {
    const renewal = adjustments.renewal;
    const baseMonthly = new Decimal(renewal.baseMonthlyTotal);
    const rateFactor = new Decimal(1).plus(renewal.indexRate);
    const yearRows: ExportCell[][] = renewal.years.map((item, index) => {
      const row = index + 8; // cabeçalho na linha 7; anos a partir da linha 8
      const exponent = index + 1;
      const factor = rateFactor.pow(exponent);
      const factorText = factor.equals(rateFactor) ? "(1+$B$3)" : `(1+$B$3)^${exponent}`;
      return [
        `Ano ${item.year}`,
        item.months,
        derivedFormula(`ROUND($B$4*${factorText},2)`, baseMonthly.times(factor), item.monthlyTotal),
        derivedFormula(`ROUND($B$4*${factorText}*B${row},2)`, baseMonthly.times(factor).times(item.months), item.annualTotal),
      ];
    });
    const yearRowCount = yearRows.length;
    adjustmentSheets.push({
      name: "Renovação",
      columns: ["Campo / Ano", "Meses", "Valor mensal (R$)", "Total do ano (R$)"],
      columnWidths: [30, 12, 24, 24],
      rows: [
        ["Prorrogação (meses)", renewal.extensionMonths],
        ["Índice anual", renewal.indexRate],
        ["Mensal atual (R$)", renewal.baseMonthlyTotal],
        ["Total da prorrogação (R$)", yearRowCount ? sumFormula("D", 8, yearRows.map((row) => row[3] ?? ""), renewal.extensionTotal) : renewal.extensionTotal],
        ["", ""],
        ["Ano", "Meses", "Valor mensal (R$)", "Total do ano (R$)"],
        ...yearRows,
      ],
    });
  }

  return {
    filename: `planilhagov-sem-demo-${input.referenceDate}.xlsx`,
    title: "PlanilhaGov · Formação de preços · Sem DEMO",
    disclaimer: DISCLAIMER,
    engineVersion: result.engineVersion,
    parameterSnapshotId: input.calculationId,
    sheets: [summary, items, bdi, parameters, warnings, ...adjustmentSheets],
  };
}
