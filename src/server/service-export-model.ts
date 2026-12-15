import { Decimal } from "../../dist/src/engine/decimal.js";
import type { ServicePlanInput, ServicePlanResult } from "@/engine/types";
import type { ExportSheetModel, ExportWorkbookModel } from "./export-model";
import { rateLabel } from "./export-model";

const DISCLAIMER = "AMBIENTE DEMONSTRATIVO · Valores e parâmetros não homologados. Confira as fontes e revise os cálculos antes de qualquer uso.";

const UNIT_LABELS: Record<string, string> = { HORA_TECNICA: "Hora técnica", M2: "m²", CHAMADO: "Chamado", UNIDADE: "Unidade", KM: "Km" };

/**
 * Workbook do regime Sem DEMO: itens de serviço, BDI do Módulo 6, parâmetros e
 * alertas. Mesmo formato de abas do workbook DEMO, sem postos e insumos.
 */
export function buildServiceExportWorkbookModel(input: ServicePlanInput, result: ServicePlanResult): ExportWorkbookModel {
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
      [`Valor global estimado · ${input.contract.durationMonths} meses (R$)`, global],
      ["", ""],
      ["CONSOLIDAÇÃO POR MÓDULO", ""],
      ...result.modules.map((module) => [`${module.code} · ${module.label}`, module.total]),
    ],
  };

  const items: ExportSheetModel = {
    name: "Itens de Serviço",
    columns: ["Código", "Descrição", "Unidade", "Quantidade mensal", "Custo direto unitário (R$)", "Custo mensal (R$)"],
    columnWidths: [16, 52, 18, 20, 26, 26],
    rows: [
      ...result.items.map((item) => [item.code, item.description, UNIT_LABELS[item.unit] ?? item.unit, item.monthlyQuantity, item.directUnitCost, item.directMonthlyCost]),
      ["TOTAL", "", "", "", "", result.directSubtotal],
    ],
  };

  const m6 = result.modules.find((module) => module.code === "M6");
  const bdi: ExportSheetModel = {
    name: "Memória BDI (M6)",
    columns: ["Módulo", "Código da rubrica", "Rubrica", "Base (R$)", "Taxa", "Valor (R$)", "Fórmula descritiva", "IDs de parâmetros"],
    columnWidths: [16, 26, 42, 20, 14, 20, 64, 30],
    rows: (m6?.rubrics ?? []).map((rubric) => [
      "M6", rubric.code, rubric.label, rubric.base, rubric.rate ?? "", rubric.value, rubric.formula, rubric.parameterIds.join("; "),
    ]),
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

  return {
    filename: `planilhagov-sem-demo-${input.referenceDate}.xlsx`,
    title: "PlanilhaGov · Formação de preços · Sem DEMO",
    disclaimer: DISCLAIMER,
    engineVersion: result.engineVersion,
    parameterSnapshotId: input.calculationId,
    sheets: [summary, items, bdi, parameters, warnings],
  };
}
