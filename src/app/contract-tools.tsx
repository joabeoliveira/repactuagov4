"use client";

import { useState } from "react";
import type {
  CalculationInput,
  CalculationResult,
  CompetenceResult,
  LinkedAccountResult,
  ModuleResult,
  ReadjustmentResult,
  ReequilibriumResult,
  RepactuationPostResult,
  RepactuationResult,
  RenewalOptions,
  RenewalProjection,
  TaxTransitionOptions,
  TaxTransitionProjection,
  TaxTransitionYearRule,
  Warning,
} from "@/engine/types";
import {
  Decimal,
  ROUNDING,
  listTaxTransitionSchedule,
  projectTaxScheduleByCompetence,
} from "../../dist/src/engine/index.js";
import type { AppArea } from "./access-shell";
import { CurrencyInput } from "./currency-input";
import { FactGeneratorSection } from "./contract-management-panel";
import "./contract-tools.css";

export type RepactuationDraft = {
  enabled: boolean;
  retroactiveMonths: number;
  inputIndex: string;
  inputIndexByPost: Record<string, string>;
  newSalaryBaseByPost: Record<string, string>;
  newBenefitsByPost: Record<
    string,
    {
      transportFare?: string;
      transportTripsPerDay?: string;
      foodAllowance?: string;
      employeeCoparticipation?: string;
    }
  >;
};

export type ReadjustmentDraft = {
  enabled: boolean;
  indexName: string;
  indexRate: string;
  applicationDate: string;
  applyToLabor: boolean;
  retroactiveMonths: number;
};

export type ReequilibriumDraft = {
  enabled: boolean;
  laborVariation: string;
  benefitsVariation: string;
  inputsVariation: string;
  retroactiveMonths: number;
  cause: string;
  justification: string;
};

export type RecompositionKind = "repactuation" | "readjustment" | "reequilibrium";

export type ContractToolArea = Extract<
  AppArea,
  "tax-transition" | "repactuation" | "readjustment" | "rebalance" | "renewal" | "linked-account"
>;

type Props = {
  area: ContractToolArea;
  input: CalculationInput;
  result: CalculationResult;
  taxOptions: TaxTransitionOptions;
  taxProjection?: TaxTransitionProjection;
  taxError?: string;
  onTaxOptionsChange: (patch: Partial<TaxTransitionOptions>) => void;
  renewalOptions: RenewalOptions;
  renewalProjection?: RenewalProjection;
  renewalError?: string;
  onRenewalOptionsChange: (patch: Partial<RenewalOptions>) => void;
  linkedAccount?: LinkedAccountResult;
  repactuationDraft: RepactuationDraft;
  repactuationProjection?: RepactuationResult;
  repactuationError?: string;
  onRepactuationChange: (patch: Partial<RepactuationDraft>) => void;
  readjustmentDraft: ReadjustmentDraft;
  readjustmentProjection?: ReadjustmentResult;
  readjustmentError?: string;
  onReadjustmentChange: (patch: Partial<ReadjustmentDraft>) => void;
  reequilibriumDraft: ReequilibriumDraft;
  reequilibriumProjection?: ReequilibriumResult;
  reequilibriumError?: string;
  onReequilibriumChange: (patch: Partial<ReequilibriumDraft>) => void;
  competenceProjection?: CompetenceResult;
  competenceError?: string;
  defaultApplicationDate?: string;
  onExport?: (format: "xlsx" | "pdf") => void;
  exporting?: boolean;
  exportError?: string;
  onApplyToBase?: (kind: RecompositionKind) => void;
  formatCurrency: (value: string) => string;
};

const labels: Record<ContractToolArea, { title: string; description: string }> = {
  "tax-transition": {
    title: "Revisão Tributária CBS/IBS",
    description: "Compare o cenário atual com premissas editáveis de transição, sem alterar o cálculo base.",
  },
  repactuation: {
    title: "Simulação de Repactuação",
    description:
      "Atualize salários, benefícios e insumos em formato de planilha e examine diferenças mensais, por módulo e retroativas.",
  },
  readjustment: {
    title: "Reajuste em sentido estrito",
    description:
      "Aplique índice de preços após o interregno de 12 meses contado da data-base (art. 25, § 7º, da Lei nº 14.133/2021).",
  },
  rebalance: {
    title: "Reequilíbrio econômico-financeiro · revisão",
    description:
      "Quantifique a variação documentada de custos por componente e registre a memória da revisão (art. 25, § 5º, da Lei nº 14.133/2021).",
  },
  renewal: {
    title: "Renovação contratual · Ano 2+",
    description: "Projete a composição de custos para um ano de renovação com os expurgos configurados.",
  },
  "linked-account": {
    title: "Conta-Depósito Vinculada",
    description: "Consulte a provisão orientativa por posto com base nos módulos e percentuais do cenário atual.",
  },
};

const READJUSTMENT_SHORTCUTS = ["3.5", "4.5", "5.0", "6.0"];

function WarningList({ warnings }: { warnings: Warning[] }) {
  if (!warnings.length) return null;
  return (
    <details className="result-messages warning-messages">
      <summary>{warnings.length} alerta(s) para conferir</summary>
      <ul>
        {warnings.map((warning, index) => (
          <li key={`${warning.code}-${warning.entityId ?? index}`}>{warning.message}</li>
        ))}
      </ul>
    </details>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );
}

function schedulePercent(rate: string): string {
  return `${(Number(rate) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 3 })}%`;
}

function scheduleIbsLabel(rule: TaxTransitionYearRule): string {
  if (rule.ibsRate !== null) {
    const value = schedulePercent(rule.ibsRate);
    if (rule.year === 2026) return `${value} (parcela estadual)`;
    if (rule.year === 2027 || rule.year === 2028) return `${value} (0,05% estadual + 0,05% municipal)`;
    return value;
  }
  const coefficient = rule.ibsReferenceCoefficient === null ? "" : schedulePercent(rule.ibsReferenceCoefficient);
  return coefficient === "100%" ? "Referência do ano (100%)" : `Referência do ano × ${coefficient}`;
}

function scheduleIssLabel(rule: TaxTransitionYearRule): string {
  if (rule.issRemainingFactor === "1") return "Integral";
  if (rule.issRemainingFactor === "0") return "Extinto";
  return `${schedulePercent(rule.issRemainingFactor)} da alíquota de 31/12/2028`;
}

function safeDecimal(value: string | number | undefined, fallback = "0"): Decimal {
  try {
    const trimmed = String(value ?? "").trim();
    return new Decimal(trimmed === "" ? fallback : trimmed);
  } catch {
    return new Decimal(fallback);
  }
}

function formatPct(value: Decimal): string {
  const sign = value.gt(0) ? "+" : "";
  return `${sign}${value.toNumber().toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

function describeDelta(
  currentStr: string,
  nextStr: string,
  formatCurrency: (value: string) => string,
): { text: string; pctText: string; tone: "up" | "down" | "zero" } {
  const current = safeDecimal(currentStr);
  const next = safeDecimal(nextStr);
  const diff = next.minus(current);
  if (diff.isZero()) {
    return { text: "—", pctText: "0,00%", tone: "zero" };
  }
  const sign = diff.gt(0) ? "+" : "-";
  const absFormatted = formatCurrency(diff.abs().toFixed(2));
  const pct = current.gt(0) ? diff.div(current).times(100) : new Decimal(0);
  const pctText = current.gt(0) ? formatPct(pct) : "—";
  return {
    text: `${sign}${absFormatted}`,
    pctText,
    tone: diff.gt(0) ? "up" : "down",
  };
}

function describePercentDelta(basePctStr: string, nextPctStr: string): { text: string; tone: "up" | "down" | "zero" } {
  const base = safeDecimal(basePctStr);
  const next = safeDecimal(nextPctStr);
  const diff = next.minus(base);
  if (diff.isZero()) return { text: "—", tone: "zero" };
  return {
    text: `${formatPct(diff)} p.p.`,
    tone: diff.gt(0) ? "up" : "down",
  };
}

interface ModuleDeltaRow {
  code: string;
  label: string;
  currentTotal: string;
  revisedTotal: string;
  diffText: string;
  pctText: string;
  tone: "up" | "down" | "zero";
}

function buildModuleComparison(
  currentResult: CalculationResult,
  revisedResult: CalculationResult,
  formatCurrency: (value: string) => string,
): ModuleDeltaRow[] {
  const currentModules: ModuleResult[] = currentResult.contracts[0]?.modules ?? [];
  const revisedModules: ModuleResult[] = revisedResult.contracts[0]?.modules ?? [];
  if (!currentModules.length && !revisedModules.length) return [];

  const orderedCodes: string[] = [];
  const labelsByCode = new Map<string, string>();
  for (const mod of [...currentModules, ...revisedModules]) {
    if (!labelsByCode.has(mod.code)) {
      orderedCodes.push(mod.code);
      labelsByCode.set(mod.code, mod.label);
    }
  }

  return orderedCodes.map((code) => {
    const curr = currentModules.find((m) => m.code === code)?.total ?? "0.00";
    const rev = revisedModules.find((m) => m.code === code)?.total ?? "0.00";
    const delta = describeDelta(curr, rev, formatCurrency);
    return {
      code,
      label: labelsByCode.get(code) ?? code,
      currentTotal: curr,
      revisedTotal: rev,
      diffText: delta.text,
      pctText: delta.pctText,
      tone: delta.tone,
    };
  });
}

function RecompositionSummary({
  revisedLabel,
  currentMonthlyTotal,
  revisedMonthlyTotal,
  monthlyDifference,
  retroactiveMonths,
  retroactiveDifference,
  posts,
  currentResult,
  revisedResult,
  warnings,
  extraCards,
  formatCurrency,
}: {
  revisedLabel: string;
  currentMonthlyTotal: string;
  revisedMonthlyTotal: string;
  monthlyDifference: string;
  retroactiveMonths: number;
  retroactiveDifference: string;
  posts: Array<{
    postId: string;
    code: string;
    currentMonthly: string;
    revisedMonthly: string;
    monthlyDifference: string;
    retroactiveDifference: string;
  }>;
  currentResult: CalculationResult;
  revisedResult: CalculationResult;
  warnings: Warning[];
  extraCards?: Array<{ label: string; value: string; hint?: string }>;
  formatCurrency: (value: string) => string;
}) {
  const totalDelta = describeDelta(currentMonthlyTotal, revisedMonthlyTotal, formatCurrency);
  const moduleRows = buildModuleComparison(currentResult, revisedResult, formatCurrency);

  return (
    <>
      <div className="recomp-kpi-grid" aria-live="polite">
        <div className="recomp-kpi-card">
          <span>Total vigente por mês</span>
          <strong>{formatCurrency(currentMonthlyTotal)}</strong>
        </div>
        <div className="recomp-kpi-card recomp-kpi-card--highlight">
          <span>{revisedLabel}</span>
          <strong>{formatCurrency(revisedMonthlyTotal)}</strong>
        </div>
        <div className="recomp-kpi-card">
          <span>Variação mensal</span>
          <strong>{formatCurrency(monthlyDifference)}</strong>
          <small className={`recomp-delta recomp-delta--${totalDelta.tone}`}>{totalDelta.pctText}</small>
        </div>
        <div className="recomp-kpi-card">
          <span>Retroativo estimado ({retroactiveMonths} {retroactiveMonths === 1 ? "mês" : "meses"})</span>
          <strong>{formatCurrency(retroactiveDifference)}</strong>
        </div>
        {extraCards?.map((card) => (
          <div className="recomp-kpi-card" key={card.label}>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            {card.hint && <small>{card.hint}</small>}
          </div>
        ))}
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Posto</th>
              <th>Atual/mês</th>
              <th>{revisedLabel}</th>
              <th>Variação/mês</th>
              <th>Variação (%)</th>
              <th>Retroativo</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((post) => {
              const delta = describeDelta(post.currentMonthly, post.revisedMonthly, formatCurrency);
              return (
                <tr key={post.postId}>
                  <th>{post.code}</th>
                  <td className="recomp-num">{formatCurrency(post.currentMonthly)}</td>
                  <td className="recomp-num">{formatCurrency(post.revisedMonthly)}</td>
                  <td className={`recomp-num recomp-delta--${delta.tone}`}>{formatCurrency(post.monthlyDifference)}</td>
                  <td className={`recomp-num recomp-delta--${delta.tone}`}>{delta.pctText}</td>
                  <td className="recomp-num">{formatCurrency(post.retroactiveDifference)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {moduleRows.length > 0 && (
        <details className="parameter-editor" open>
          <summary>Comparativo por módulo (antes / depois / diferença)</summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Módulo</th>
                  <th>Descrição</th>
                  <th>Atual/mês</th>
                  <th>{revisedLabel}</th>
                  <th>Diferença (R$)</th>
                  <th>Diferença (%)</th>
                </tr>
              </thead>
              <tbody>
                {moduleRows.map((row) => (
                  <tr key={row.code}>
                    <th className="module-code">{row.code}</th>
                    <td style={{ textAlign: "left" }}>{row.label}</td>
                    <td className="recomp-num">{formatCurrency(row.currentTotal)}</td>
                    <td className="recomp-num">{formatCurrency(row.revisedTotal)}</td>
                    <td className={`recomp-num recomp-delta--${row.tone}`}>{row.diffText}</td>
                    <td className={`recomp-num recomp-delta--${row.tone}`}>{row.pctText}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <WarningList warnings={warnings} />
    </>
  );
}

function RecompositionActions({
  kind,
  canApply,
  canExport,
  confirmingKind,
  onRequestConfirm,
  onCancelConfirm,
  onConfirmApply,
  onExport,
  exporting,
  exportError,
}: {
  kind: RecompositionKind;
  canApply: boolean;
  canExport: boolean;
  confirmingKind: RecompositionKind | null;
  onRequestConfirm: (kind: RecompositionKind) => void;
  onCancelConfirm: () => void;
  onConfirmApply: (kind: RecompositionKind) => void;
  onExport?: (format: "xlsx" | "pdf") => void;
  exporting?: boolean;
  exportError?: string;
}) {
  const isConfirming = confirmingKind === kind;

  return (
    <>
      <div className="recomp-action-bar">
        <div className="recomp-action-group">
          <button
            type="button"
            className="button button-secondary"
            disabled={!onExport || !canExport || exporting}
            onClick={() => onExport?.("xlsx")}
          >
            {exporting ? "Gerando..." : "Baixar Excel"}
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={!onExport || !canExport || exporting}
            onClick={() => onExport?.("pdf")}
          >
            {exporting ? "Gerando..." : "Baixar PDF"}
          </button>
        </div>

        <div className="recomp-action-group">
          <button
            type="button"
            className="button button-primary"
            disabled={!onApplyToBaseAvailable(onConfirmApply, canApply) || isConfirming}
            onClick={() => onRequestConfirm(kind)}
          >
            Aplicar à planilha base
          </button>
        </div>
      </div>

      {exportError && (
        <p className="field-error" role="alert">
          {exportError}
        </p>
      )}

      {isConfirming && (
        <div className="recomp-confirm-box" role="alertdialog" aria-labelledby={`confirm-apply-${kind}`}>
          <p id={`confirm-apply-${kind}`}>
            <strong>Confirmar aplicação à planilha base?</strong> A planilha base passa a refletir os novos valores
            calculados nesta simulação (salários, benefícios e insumos atualizados) e esta simulação será limpa.
          </p>
          <div className="recomp-confirm-actions">
            <button type="button" className="button button-primary" onClick={() => onConfirmApply(kind)}>
              Confirmar aplicação
            </button>
            <button type="button" className="button button-secondary" onClick={onCancelConfirm}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function onApplyToBaseAvailable(handler: unknown, canApply: boolean): boolean {
  return typeof handler === "function" && canApply;
}

function TaxTransitionScheduleTable() {
  const schedule = listTaxTransitionSchedule();
  return (
    <details className="parameter-editor" open>
      <summary>Cronograma oficial CBS/IBS por ano-calendário</summary>
      <p className="field-note">
        LC 214/2025 (texto compilado), ADCT arts. 125–130 e Resolução do Senado nº 61/2026. Os valores pendentes (2028 em
        diante) dependem de resolução do Senado Federal e não são fixados pelo motor; a tabela é orientativa e não
        homologa alíquotas nem substitui a resolução.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Ano</th>
              <th>CBS</th>
              <th>IBS / coeficiente</th>
              <th>PIS/COFINS</th>
              <th>ISS</th>
              <th>Base legal</th>
            </tr>
          </thead>
          <tbody>
            {schedule.map((rule) => (
              <tr key={rule.year}>
                <th>{rule.year}</th>
                <td>{rule.cbsRate === null ? "Pendente (resolução do Senado)" : schedulePercent(rule.cbsRate)}</td>
                <td>{scheduleIbsLabel(rule)}</td>
                <td>{rule.pisCofinsExtinto ? "Extintos" : "Integral (compensável)"}</td>
                <td>{scheduleIssLabel(rule)}</td>
                <td>{rule.legalBasis}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function TaxScheduleProjectionTable({
  input,
  taxOptions,
  formatCurrency,
}: {
  input: CalculationInput;
  taxOptions: TaxTransitionOptions;
  formatCurrency: (value: string) => string;
}) {
  let projection: ReturnType<typeof projectTaxScheduleByCompetence>;
  try {
    projection = projectTaxScheduleByCompetence(input, { taxTransition: taxOptions });
  } catch {
    return null;
  }
  const pendingLabel = (rate: string | null) => (rate === null ? "Pendente" : schedulePercent(rate));
  return (
    <details className="parameter-editor" open={projection.variesByCompetence || projection.pendingMonths > 0}>
      <summary>
        Preço mensal plurianual pelo cronograma oficial · {projection.years.length} ano(s) ·{" "}
        {projection.pendingMonths > 0
          ? `${projection.pendingMonths} mês(es) pendente(s) de resolução do Senado`
          : `total simulado ${formatCurrency(projection.simulatedPeriodTotal ?? "0.00")}`}
      </summary>
      <p className="field-note">
        Aplica por ano-calendário a taxa combinada (CBS + IBS) do cronograma oficial sobre a base antes dos tributos.
        Anos pendentes de resolução do Senado não recebem alíquota estimada nem valor simulado.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Ano</th>
              <th>CBS</th>
              <th>IBS</th>
              <th>Taxa combinada</th>
              <th>Valor mensal simulado</th>
              <th>Diferença mensal</th>
            </tr>
          </thead>
          <tbody>
            {projection.years.map((year) => (
              <tr key={year.year}>
                <th>{year.year}</th>
                <td>{pendingLabel(year.cbsRate)}</td>
                <td>{pendingLabel(year.ibsRate)}</td>
                <td>
                  {year.combinedRate === null ? (
                    <span className="draft-tag">Pendente de resolução do Senado</span>
                  ) : (
                    schedulePercent(year.combinedRate)
                  )}
                </td>
                <td>{year.simulatedMonthly === null ? "—" : formatCurrency(year.simulatedMonthly)}</td>
                <td>{year.monthlyDifference === null ? "—" : formatCurrency(year.monthlyDifference)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="field-hint">
        {projection.pendingMonths > 0
          ? `Projeção incompleta: ${projection.pendingMonths} de ${projection.totalMonths} competências em anos pendentes (${projection.pendingYears.join(", ")}).`
          : projection.variesByCompetence
            ? `O preço mensal varia entre competências: total vigente ${formatCurrency(projection.currentPeriodTotal)} e total simulado ${formatCurrency(projection.simulatedPeriodTotal ?? "0.00")} no período de ${projection.totalMonths} meses.`
            : "Preço mensal estável no período pelo cronograma oficial."}
      </p>
      <WarningList warnings={projection.warnings} />
    </details>
  );
}

export function ContractTools({
  area,
  input,
  result,
  taxOptions,
  taxProjection,
  taxError,
  onTaxOptionsChange,
  renewalOptions,
  renewalProjection,
  renewalError,
  onRenewalOptionsChange,
  linkedAccount,
  repactuationDraft,
  repactuationProjection,
  repactuationError,
  onRepactuationChange,
  readjustmentDraft,
  readjustmentProjection,
  readjustmentError,
  onReadjustmentChange,
  reequilibriumDraft,
  reequilibriumProjection,
  reequilibriumError,
  onReequilibriumChange,
  competenceProjection,
  competenceError,
  defaultApplicationDate,
  onExport,
  exporting,
  exportError,
  onApplyToBase,
  formatCurrency,
}: Props) {
  const heading = labels[area];

  const [quickSalaryPct, setQuickSalaryPct] = useState("5.00");
  const [quickVaMode, setQuickVaMode] = useState<"value" | "percent">("value");
  const [quickVaValue, setQuickVaValue] = useState(() => input.posts[0]?.benefits.foodAllowance ?? "0.00");
  const [quickVaPct, setQuickVaPct] = useState("5.00");
  const [quickVtFare, setQuickVtFare] = useState(() => input.posts[0]?.benefits.transportFare ?? "0.00");
  const [confirmingKind, setConfirmingKind] = useState<RecompositionKind | null>(null);

  const effectiveApplicationDate = readjustmentDraft.applicationDate || defaultApplicationDate || "";
  const canExport = result.status !== "INVALID";

  function applyQuickSalaryPercent() {
    const pct = safeDecimal(quickSalaryPct, "0");
    const factor = new Decimal(1).plus(pct.div(100));
    const nextSalaries: Record<string, string> = { ...repactuationDraft.newSalaryBaseByPost };
    for (const post of input.posts) {
      nextSalaries[post.id] = safeDecimal(post.salaryBase)
        .times(factor)
        .toDecimalPlaces(2, ROUNDING)
        .toFixed(2);
    }
    onRepactuationChange({ enabled: true, newSalaryBaseByPost: nextSalaries });
  }

  function applyQuickVa() {
    const nextBenefits = { ...repactuationDraft.newBenefitsByPost };
    if (quickVaMode === "value") {
      const normalized = safeDecimal(quickVaValue, "0").toDecimalPlaces(2, ROUNDING).toFixed(2);
      for (const post of input.posts) {
        nextBenefits[post.id] = { ...nextBenefits[post.id], foodAllowance: normalized };
      }
    } else {
      const factor = new Decimal(1).plus(safeDecimal(quickVaPct, "0").div(100));
      for (const post of input.posts) {
        const updated = safeDecimal(post.benefits.foodAllowance)
          .times(factor)
          .toDecimalPlaces(2, ROUNDING)
          .toFixed(2);
        nextBenefits[post.id] = { ...nextBenefits[post.id], foodAllowance: updated };
      }
    }
    onRepactuationChange({ enabled: true, newBenefitsByPost: nextBenefits });
  }

  function applyQuickVtFare() {
    const normalized = safeDecimal(quickVtFare, "0").toDecimalPlaces(2, ROUNDING).toFixed(2);
    const nextBenefits = { ...repactuationDraft.newBenefitsByPost };
    for (const post of input.posts) {
      nextBenefits[post.id] = { ...nextBenefits[post.id], transportFare: normalized };
    }
    onRepactuationChange({ enabled: true, newBenefitsByPost: nextBenefits });
  }

  function clearRepactuation() {
    setConfirmingKind(null);
    onRepactuationChange({
      enabled: false,
      retroactiveMonths: 0,
      inputIndex: "0",
      inputIndexByPost: {},
      newSalaryBaseByPost: {},
      newBenefitsByPost: {},
    });
  }

  function clearReadjustment() {
    setConfirmingKind(null);
    onReadjustmentChange({
      enabled: false,
      indexName: "IPCA",
      indexRate: "0",
      applicationDate: "",
      applyToLabor: false,
      retroactiveMonths: 0,
    });
  }

  function clearReequilibrium() {
    setConfirmingKind(null);
    onReequilibriumChange({
      enabled: false,
      laborVariation: "0",
      benefitsVariation: "0",
      inputsVariation: "0",
      retroactiveMonths: 0,
      cause: "FATO_IMPREVISIVEL",
      justification: "",
    });
  }

  function handleConfirmApply(kind: RecompositionKind) {
    setConfirmingKind(null);
    onApplyToBase?.(kind);
  }

  const readjustmentPosts: RepactuationPostResult[] = (readjustmentProjection?.posts ?? []).map((post) => ({
    postId: post.postId,
    code: post.code,
    currentMonthly: post.currentMonthly,
    revisedMonthly: post.readjustedMonthly,
    monthlyDifference: post.monthlyDifference,
    retroactiveDifference: post.retroactiveDifference,
  }));

  return (
    <main className="app-shell contract-tools-page">
      <section className="intro">
        <p className="eyebrow">APOIO CONTRATUAL E AUDITORIA</p>
        <h1>{heading.title}</h1>
        <p>{heading.description}</p>
      </section>
      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">
          i
        </span>
        <p>
          <strong>Dados desta sessão.</strong> As simulações não alteram a planilha base nem o PlanSnapshot até você
          confirmar em &ldquo;Aplicar à planilha base&rdquo;. Os resultados são orientativos; confira premissas e
          documentos antes de usá-los.
        </p>
      </div>

      {area === "tax-transition" && (
        <section className="panel contract-tool-panel" aria-labelledby="tax-transition-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">SIMULAÇÃO OPCIONAL</p>
              <h2 id="tax-transition-heading">Revisão Tributária · Transição CBS/IBS</h2>
            </div>
            <span className="draft-tag">Orientativa · não homologada</span>
          </div>
          <p className="field-note">
            A variação calculada não reconhece automaticamente direito a reequilíbrio. Confira carga efetiva,
            elegibilidade e créditos com a documentação do contratado.
          </p>
          <TaxTransitionScheduleTable />
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={taxOptions.enabled === true}
              onChange={(event) => onTaxOptionsChange({ enabled: event.target.checked })}
            />
            <span>Incluir simulação CBS/IBS</span>
          </label>
          {taxOptions.enabled && (
            <>
              <p className="field-note">
                Perfil considerado: <strong>{input.taxProfile.type.replaceAll("_", " ")}</strong>. As opções permanecem
                nesta sessão.
              </p>
              <div className="form-grid tax-fields">
                <Field label="Alíquota alvo CBS/IBS (%)">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={Number(taxOptions.targetRate ?? 0.063) * 100}
                    onChange={(event) =>
                      onTaxOptionsChange({ targetRate: String(Math.max(0, Number(event.target.value)) / 100) })
                    }
                  />
                </Field>
                <Field label="Insumos estimados elegíveis (%)">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={Number(taxOptions.creditableInputShare ?? 0) * 100}
                    onChange={(event) =>
                      onTaxOptionsChange({
                        creditableInputShare: String(Math.max(0, Number(event.target.value)) / 100),
                      })
                    }
                  />
                </Field>
                <Field label="Crédito efetivo sobre insumos elegíveis (%)">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={Number(taxOptions.effectiveCreditRate ?? 0) * 100}
                    onChange={(event) =>
                      onTaxOptionsChange({
                        effectiveCreditRate: String(Math.max(0, Number(event.target.value)) / 100),
                      })
                    }
                  />
                </Field>
              </div>
              <label className="toggle-field">
                <input
                  type="checkbox"
                  checked={taxOptions.includeInIssBase === true}
                  onChange={(event) => onTaxOptionsChange({ includeInIssBase: event.target.checked })}
                />
                <span>Incluir CBS/IBS estimado na base de cálculo do ISS</span>
              </label>
              {input.taxProfile.type === "SIMPLES_ANEXO_IV" && (
                <>
                  <label className="toggle-field">
                    <input
                      type="checkbox"
                      checked={taxOptions.hybridRegime === true}
                      onChange={(event) => onTaxOptionsChange({ hybridRegime: event.target.checked })}
                    />
                    <span>Simular opção voluntária pelo Simples híbrido</span>
                  </label>
                  {taxOptions.hybridRegime && (
                    <Field label="Outros tributos efetivos mantidos no Simples híbrido (%)">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={Number(taxOptions.hybridRetainedTaxRate ?? 0) * 100}
                        onChange={(event) =>
                          onTaxOptionsChange({
                            hybridRetainedTaxRate: String(Math.max(0, Number(event.target.value)) / 100),
                          })
                        }
                      />
                    </Field>
                  )}
                </>
              )}
              {taxProjection && (
                <>
                  <div className="tool-result-grid" aria-live="polite">
                    <div>
                      <span>Atual por mês</span>
                      <strong>{formatCurrency(taxProjection.currentMonthlyTotal)}</strong>
                    </div>
                    <div>
                      <span>Simulado por mês</span>
                      <strong>{formatCurrency(taxProjection.simulatedMonthlyTotal)}</strong>
                    </div>
                    <div>
                      <span>Variação mensal</span>
                      <strong>
                        {formatCurrency(taxProjection.monthlyDifference)} ({taxProjection.monthlyChangePercent ?? "—"}%)
                      </strong>
                    </div>
                    <div>
                      <span>Variação anual</span>
                      <strong>{formatCurrency(taxProjection.annualDifference)}</strong>
                    </div>
                    <div>
                      <span>Peso da mão de obra</span>
                      <strong>{taxProjection.laborSharePercent}%</strong>
                    </div>
                    <div>
                      <span>Peso dos insumos</span>
                      <strong>{taxProjection.inputsSharePercent}%</strong>
                    </div>
                  </div>
                  <details className="parameter-editor">
                    <summary>Detalhar variação por posto</summary>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Posto</th>
                            <th>Atual/mês</th>
                            <th>Simulado/mês</th>
                            <th>Variação/mês</th>
                            <th>Variação/ano</th>
                          </tr>
                        </thead>
                        <tbody>
                          {taxProjection.posts.map((post) => (
                            <tr key={post.postId}>
                              <th>{post.code}</th>
                              <td>{formatCurrency(post.currentMonthly)}</td>
                              <td>{formatCurrency(post.simulatedMonthly)}</td>
                              <td>{formatCurrency(post.monthlyDifference)}</td>
                              <td>{formatCurrency(post.annualDifference)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                  <WarningList warnings={taxProjection.warnings} />
                </>
              )}
              {taxError && (
                <p className="field-error" role="alert">
                  {taxError}
                </p>
              )}
            </>
          )}
          {competenceProjection && (
            <details className="parameter-editor" open={competenceProjection.variesByCompetence}>
              <summary>
                Preço mensal por competência · {competenceProjection.months.length} meses · total{" "}
                {formatCurrency(competenceProjection.totalPeriod)}
              </summary>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Competência</th>
                      <th>Valor mensal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {competenceProjection.months.map((month) => (
                      <tr key={month.competence}>
                        <th>{month.competence}</th>
                        <td>{formatCurrency(month.totalMonthly)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="field-hint">
                {competenceProjection.variesByCompetence
                  ? "O valor varia porque os parâmetros vigentes mudam entre competências."
                  : "Parâmetros estáveis na vigência: valor constante por competência."}
              </p>
            </details>
          )}
          {competenceError && (
            <p className="field-error" role="alert">
              {competenceError}
            </p>
          )}
          {result.status !== "INVALID" && (
            <TaxScheduleProjectionTable input={input} taxOptions={taxOptions} formatCurrency={formatCurrency} />
          )}
        </section>
      )}

      {area === "repactuation" && (
        <section className="panel contract-tool-panel" aria-labelledby="repactuation-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">RECOMPOSIÇÃO DE CUSTOS</p>
              <h2 id="repactuation-heading">Repactuação</h2>
            </div>
            <div className="recomp-panel-actions-top">
              <span className="draft-tag">Simulação · não homologada</span>
              <button
                type="button"
                className="button button-quiet"
                disabled={!repactuationDraft.enabled}
                onClick={clearRepactuation}
              >
                Limpar simulação
              </button>
            </div>
          </div>

          <p className="field-note">
            Informe os valores e índices da nova CCT ou ajuste cada posto diretamente na tabela abaixo. A simulação não
            confirma data-base, direito ou percentual aplicável.
          </p>

          <div className="recomp-quickbar" aria-label="Preenchimento rápido da repactuação">
            <div className="recomp-quickbar-header">
              <h3>Preenchimento rápido (aplica a todos os postos)</h3>
              <span className="field-hint">Os valores aplicados podem ser refinados posto a posto na planilha.</span>
            </div>

            <div className="recomp-quickbar-grid">
              <div className="recomp-quick-item">
                <label className="recomp-quick-label" htmlFor="quick-salary-pct">
                  Reajuste salarial da nova CCT (%)
                </label>
                <div className="recomp-quick-controls">
                  <div className="input-suffix">
                    <input
                      id="quick-salary-pct"
                      type="number"
                      min="0"
                      step="0.01"
                      value={quickSalaryPct}
                      onChange={(event) => setQuickSalaryPct(event.target.value)}
                    />
                    <span>%</span>
                  </div>
                  <button type="button" className="button button-secondary" onClick={applyQuickSalaryPercent}>
                    Aplicar aos postos
                  </button>
                </div>
              </div>

              <div className="recomp-quick-item">
                <div className="recomp-quickbar-header">
                  <span className="recomp-quick-label">Novo vale-alimentação (VA)</span>
                  <div className="recomp-mode-toggle" role="group" aria-label="Modo de preenchimento do VA">
                    <button
                      type="button"
                      aria-pressed={quickVaMode === "value"}
                      onClick={() => setQuickVaMode("value")}
                    >
                      R$
                    </button>
                    <button
                      type="button"
                      aria-pressed={quickVaMode === "percent"}
                      onClick={() => setQuickVaMode("percent")}
                    >
                      %
                    </button>
                  </div>
                </div>
                <div className="recomp-quick-controls">
                  {quickVaMode === "value" ? (
                    <CurrencyInput id="quick-va-value" value={quickVaValue} onChange={setQuickVaValue} />
                  ) : (
                    <div className="input-suffix">
                      <input
                        id="quick-va-pct"
                        type="number"
                        min="-100"
                        step="0.01"
                        value={quickVaPct}
                        onChange={(event) => setQuickVaPct(event.target.value)}
                      />
                      <span>%</span>
                    </div>
                  )}
                  <button type="button" className="button button-secondary" onClick={applyQuickVa}>
                    Aplicar aos postos
                  </button>
                </div>
              </div>

              <div className="recomp-quick-item">
                <label className="recomp-quick-label" htmlFor="quick-vt-fare">
                  Nova tarifa de VT (R$)
                </label>
                <div className="recomp-quick-controls">
                  <CurrencyInput id="quick-vt-fare" value={quickVtFare} onChange={setQuickVtFare} />
                  <button type="button" className="button button-secondary" onClick={applyQuickVtFare}>
                    Aplicar aos postos
                  </button>
                </div>
              </div>

              <div className="recomp-quick-item">
                <span className="recomp-quick-label">Insumos e retroativo</span>
                <div className="recomp-quick-controls">
                  <Field label="Índice geral de insumos (%)">
                    <div className="input-suffix">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={repactuationDraft.inputIndex}
                        onChange={(event) =>
                          onRepactuationChange({ enabled: true, inputIndex: event.target.value })
                        }
                      />
                      <span>%</span>
                    </div>
                  </Field>
                  <Field label="Meses retroativos">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={repactuationDraft.retroactiveMonths}
                      onChange={(event) =>
                        onRepactuationChange({
                          enabled: true,
                          retroactiveMonths: Math.max(0, Math.floor(Number(event.target.value) || 0)),
                        })
                      }
                    />
                  </Field>
                </div>
              </div>
            </div>
          </div>

          <div className="table-scroll recomp-sheet-wrap">
            <table className="recomp-sheet-table" aria-label="Planilha de repactuação por posto">
              <thead>
                <tr>
                  <th rowSpan={2}>Posto</th>
                  <th colSpan={3}>Salário-base</th>
                  <th colSpan={3}>Vale-alimentação (VA)</th>
                  <th colSpan={3}>Tarifa de VT</th>
                  <th colSpan={3}>Insumos (%)</th>
                </tr>
                <tr>
                  <th>Atual</th>
                  <th>Novo</th>
                  <th>Variação</th>
                  <th>Atual</th>
                  <th>Novo</th>
                  <th>Variação</th>
                  <th>Atual</th>
                  <th>Novo</th>
                  <th>Variação</th>
                  <th>Geral</th>
                  <th>Novo %</th>
                  <th>Variação</th>
                </tr>
              </thead>
              <tbody>
                {input.posts.map((post) => {
                  const newSalary = repactuationDraft.newSalaryBaseByPost[post.id] || post.salaryBase;
                  const salaryDelta = describeDelta(post.salaryBase, newSalary, formatCurrency);

                  const newVa = repactuationDraft.newBenefitsByPost[post.id]?.foodAllowance || post.benefits.foodAllowance;
                  const vaDelta = describeDelta(post.benefits.foodAllowance, newVa, formatCurrency);

                  const newVt = repactuationDraft.newBenefitsByPost[post.id]?.transportFare || post.benefits.transportFare;
                  const vtDelta = describeDelta(post.benefits.transportFare, newVt, formatCurrency);

                  const baseInputsPct = repactuationDraft.inputIndex || "0";
                  const postInputsPct = repactuationDraft.inputIndexByPost[post.id] ?? "";
                  const effectiveInputsPct = postInputsPct.trim() === "" ? baseInputsPct : postInputsPct;
                  const inputsDelta = describePercentDelta("0", effectiveInputsPct);

                  return (
                    <tr key={post.id}>
                      <th className="recomp-post-cell">
                        <span className="recomp-post-title">{post.code}</span>
                        <span className="recomp-post-meta">
                          {post.role || "Posto"} · qtd {post.quantity}
                        </span>
                      </th>

                      <td className="recomp-num">{formatCurrency(post.salaryBase)}</td>
                      <td className="recomp-cell-editor">
                        <CurrencyInput
                          id={`repact-salary-${post.id}`}
                          value={newSalary}
                          onChange={(value) =>
                            onRepactuationChange({
                              enabled: true,
                              newSalaryBaseByPost: {
                                ...repactuationDraft.newSalaryBaseByPost,
                                [post.id]: value,
                              },
                            })
                          }
                        />
                      </td>
                      <td className={`recomp-num recomp-delta recomp-delta--${salaryDelta.tone}`}>
                        {salaryDelta.text}
                        {salaryDelta.tone !== "zero" ? ` (${salaryDelta.pctText})` : ""}
                      </td>

                      <td className="recomp-num">{formatCurrency(post.benefits.foodAllowance)}</td>
                      <td className="recomp-cell-editor">
                        <CurrencyInput
                          id={`repact-va-${post.id}`}
                          value={newVa}
                          onChange={(value) =>
                            onRepactuationChange({
                              enabled: true,
                              newBenefitsByPost: {
                                ...repactuationDraft.newBenefitsByPost,
                                [post.id]: {
                                  ...repactuationDraft.newBenefitsByPost[post.id],
                                  foodAllowance: value,
                                },
                              },
                            })
                          }
                        />
                      </td>
                      <td className={`recomp-num recomp-delta recomp-delta--${vaDelta.tone}`}>
                        {vaDelta.text}
                        {vaDelta.tone !== "zero" ? ` (${vaDelta.pctText})` : ""}
                      </td>

                      <td className="recomp-num">{formatCurrency(post.benefits.transportFare)}</td>
                      <td className="recomp-cell-editor">
                        <CurrencyInput
                          id={`repact-vt-${post.id}`}
                          value={newVt}
                          onChange={(value) =>
                            onRepactuationChange({
                              enabled: true,
                              newBenefitsByPost: {
                                ...repactuationDraft.newBenefitsByPost,
                                [post.id]: {
                                  ...repactuationDraft.newBenefitsByPost[post.id],
                                  transportFare: value,
                                },
                              },
                            })
                          }
                        />
                      </td>
                      <td className={`recomp-num recomp-delta recomp-delta--${vtDelta.tone}`}>
                        {vtDelta.text}
                        {vtDelta.tone !== "zero" ? ` (${vtDelta.pctText})` : ""}
                      </td>

                      <td className="recomp-num">{safeDecimal(baseInputsPct).toFixed(2)}%</td>
                      <td className="recomp-cell-editor recomp-cell-editor--pct">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          aria-label={`Índice de insumos do posto ${post.code} (%)`}
                          placeholder={baseInputsPct}
                          value={postInputsPct}
                          onChange={(event) =>
                            onRepactuationChange({
                              enabled: true,
                              inputIndexByPost: {
                                ...repactuationDraft.inputIndexByPost,
                                [post.id]: event.target.value,
                              },
                            })
                          }
                        />
                      </td>
                      <td className={`recomp-num recomp-delta recomp-delta--${inputsDelta.tone}`}>
                        {inputsDelta.text}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <details className="parameter-editor">
            <summary>Ajustes opcionais de viagens/dia de VT e coparticipação por posto</summary>
            <div className="form-grid">
              {input.posts.map((post) => (
                <fieldset className="form-section" key={post.id}>
                  <legend>
                    {post.code} · {post.role || "Posto"}
                  </legend>
                  <div className="form-grid">
                    <Field label="Viagens por dia (opcional)">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder={String(post.benefits.transportTripsPerDay)}
                        value={repactuationDraft.newBenefitsByPost[post.id]?.transportTripsPerDay ?? ""}
                        onChange={(event) =>
                          onRepactuationChange({
                            enabled: true,
                            newBenefitsByPost: {
                              ...repactuationDraft.newBenefitsByPost,
                              [post.id]: {
                                ...repactuationDraft.newBenefitsByPost[post.id],
                                transportTripsPerDay: event.target.value,
                              },
                            },
                          })
                        }
                      />
                    </Field>
                    <Field label="Coparticipação do empregado (R$) · opcional">
                      <CurrencyInput
                        id={`repact-copart-${post.id}`}
                        value={
                          repactuationDraft.newBenefitsByPost[post.id]?.employeeCoparticipation ||
                          post.benefits.employeeCoparticipation
                        }
                        onChange={(value) =>
                          onRepactuationChange({
                            enabled: true,
                            newBenefitsByPost: {
                              ...repactuationDraft.newBenefitsByPost,
                              [post.id]: {
                                ...repactuationDraft.newBenefitsByPost[post.id],
                                employeeCoparticipation: value,
                              },
                            },
                          })
                        }
                      />
                    </Field>
                  </div>
                </fieldset>
              ))}
            </div>
          </details>

          {!repactuationDraft.enabled && (
            <div className="recomp-empty-state">
              Simulação pronta para preenchimento. Use o preenchimento rápido acima ou edite qualquer célula da planilha
              para calcular o impacto mensal, retroativo e por módulo.
            </div>
          )}

          {repactuationDraft.enabled && repactuationProjection && (
            <RecompositionSummary
              revisedLabel="Total revisado por mês"
              currentMonthlyTotal={repactuationProjection.currentMonthlyTotal}
              revisedMonthlyTotal={repactuationProjection.revisedMonthlyTotal}
              monthlyDifference={repactuationProjection.monthlyDifference}
              retroactiveMonths={repactuationProjection.retroactiveMonths}
              retroactiveDifference={repactuationProjection.retroactiveDifference}
              posts={repactuationProjection.posts}
              currentResult={repactuationProjection.currentResult}
              revisedResult={repactuationProjection.revisedResult}
              warnings={repactuationProjection.warnings}
              formatCurrency={formatCurrency}
            />
          )}

          {repactuationDraft.enabled && repactuationError && (
            <p className="field-error" role="alert">
              {repactuationError}
            </p>
          )}

          <RecompositionActions
            kind="repactuation"
            canApply={Boolean(repactuationDraft.enabled && repactuationProjection)}
            canExport={canExport}
            confirmingKind={confirmingKind}
            onRequestConfirm={setConfirmingKind}
            onCancelConfirm={() => setConfirmingKind(null)}
            onConfirmApply={handleConfirmApply}
            onExport={onExport}
            exporting={exporting}
            exportError={exportError}
          />
        </section>
      )}

      {area === "readjustment" && (
        <section className="panel contract-tool-panel" aria-labelledby="readjustment-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">RECOMPOSIÇÃO DE CUSTOS</p>
              <h2 id="readjustment-heading">Reajuste em sentido estrito</h2>
            </div>
            <div className="recomp-panel-actions-top">
              <span className="draft-tag">Simulação · não homologada</span>
              <button
                type="button"
                className="button button-quiet"
                disabled={!readjustmentDraft.enabled}
                onClick={clearReadjustment}
              >
                Limpar simulação
              </button>
            </div>
          </div>

          <p className="field-note">
            Índice de preços aplicado após o interregno mínimo de 12 meses contado da data-base (art. 25, § 7º, da Lei
            nº 14.133/2021). Em contratos DEMO o índice incide somente sobre os insumos do Módulo 5, com repercussão em
            custos indiretos, lucro e tributos (BDI).
          </p>

          <div className="recomp-shortcuts" role="group" aria-label="Atalhos de índice para simulação">
            <span className="recomp-shortcuts-label">Atalhos de simulação (referência orientativa):</span>
            {READJUSTMENT_SHORTCUTS.map((rate) => (
              <button
                key={rate}
                type="button"
                className="recomp-shortcut-btn"
                aria-pressed={readjustmentDraft.enabled && readjustmentDraft.indexRate === rate}
                onClick={() =>
                  onReadjustmentChange({
                    enabled: true,
                    indexRate: rate,
                    applicationDate: effectiveApplicationDate,
                  })
                }
              >
                {rate.replace(".", ",")}%
              </button>
            ))}
          </div>

          <div className="form-grid">
            <Field label="Índice aplicado">
              <select
                value={readjustmentDraft.indexName}
                onChange={(event) =>
                  onReadjustmentChange({
                    enabled: true,
                    indexName: event.target.value,
                    applicationDate: effectiveApplicationDate,
                  })
                }
              >
                <option value="IPCA">IPCA</option>
                <option value="INPC">INPC</option>
                <option value="IGP-M">IGP-M</option>
                <option value="SETORIAL">Setorial / específico</option>
              </select>
            </Field>
            <Field
              label="Índice acumulado no período (%)"
              hint="Índice acumulado nos 12 meses contados da data-base."
            >
              <div className="input-suffix">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={readjustmentDraft.indexRate}
                  onChange={(event) =>
                    onReadjustmentChange({
                      enabled: true,
                      indexRate: event.target.value,
                      applicationDate: effectiveApplicationDate,
                    })
                  }
                />
                <span>%</span>
              </div>
            </Field>
            <Field label="Data-base (orçamento estimado)" hint="Marco inicial do interregno; vem do cenário base.">
              <input type="date" value={input.referenceDate} readOnly disabled />
            </Field>
            <Field
              label="Competência da aplicação"
              hint={
                defaultApplicationDate
                  ? `Sugerida automaticamente (data-base + 12 meses: ${defaultApplicationDate}).`
                  : "Precisa observar ao menos 12 meses completos desde a data-base."
              }
            >
              <input
                type="date"
                value={effectiveApplicationDate}
                onChange={(event) =>
                  onReadjustmentChange({
                    enabled: true,
                    applicationDate: event.target.value,
                  })
                }
              />
            </Field>
            <Field label="Meses retroativos">
              <input
                type="number"
                min="0"
                step="1"
                value={readjustmentDraft.retroactiveMonths}
                onChange={(event) =>
                  onReadjustmentChange({
                    enabled: true,
                    retroactiveMonths: Math.max(0, Math.floor(Number(event.target.value) || 0)),
                    applicationDate: effectiveApplicationDate,
                  })
                }
              />
            </Field>
          </div>

          <label className="toggle-field">
            <input
              type="checkbox"
              checked={readjustmentDraft.applyToLabor}
              onChange={(event) =>
                onReadjustmentChange({
                  enabled: true,
                  applyToLabor: event.target.checked,
                  applicationDate: effectiveApplicationDate,
                })
              }
            />
            <span>Aplicar o índice também à mão de obra · atenção ao risco de bis in idem com a repactuação</span>
          </label>

          {!readjustmentDraft.enabled && (
            <div className="recomp-empty-state">
              Simulação pronta para preenchimento. Escolha um atalho de percentual ou informe o índice acumulado para
              calcular o reajuste com a competência sugerida ({effectiveApplicationDate || "data-base + 12 meses"}).
            </div>
          )}

          {readjustmentDraft.enabled && readjustmentProjection && (
            <RecompositionSummary
              revisedLabel="Total reajustado por mês"
              currentMonthlyTotal={readjustmentProjection.currentMonthlyTotal}
              revisedMonthlyTotal={readjustmentProjection.readjustedMonthlyTotal}
              monthlyDifference={readjustmentProjection.monthlyDifference}
              retroactiveMonths={readjustmentProjection.retroactiveMonths}
              retroactiveDifference={readjustmentProjection.retroactiveDifference}
              posts={readjustmentPosts}
              currentResult={readjustmentProjection.currentResult}
              revisedResult={readjustmentProjection.readjustedResult}
              warnings={readjustmentProjection.warnings}
              extraCards={[
                {
                  label: "Interregno apurado",
                  value: `${readjustmentProjection.monthsBetween} meses`,
                  hint: `${readjustmentProjection.baseDate} → ${readjustmentProjection.applicationDate}`,
                },
                {
                  label: "Variação anual",
                  value: formatCurrency(readjustmentProjection.annualDifference),
                },
              ]}
              formatCurrency={formatCurrency}
            />
          )}

          {readjustmentDraft.enabled && readjustmentError && (
            <p className="field-error" role="alert">
              {readjustmentError}
            </p>
          )}

          <RecompositionActions
            kind="readjustment"
            canApply={Boolean(readjustmentDraft.enabled && readjustmentProjection)}
            canExport={canExport}
            confirmingKind={confirmingKind}
            onRequestConfirm={setConfirmingKind}
            onCancelConfirm={() => setConfirmingKind(null)}
            onConfirmApply={handleConfirmApply}
            onExport={onExport}
            exporting={exporting}
            exportError={exportError}
          />
        </section>
      )}

      {area === "rebalance" && (
        <section className="panel contract-tool-panel" aria-labelledby="rebalance-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">RECOMPOSIÇÃO DE CUSTOS</p>
              <h2 id="rebalance-heading">Reequilíbrio econômico-financeiro · revisão</h2>
            </div>
            <div className="recomp-panel-actions-top">
              <span className="draft-tag">Simulação · não homologada</span>
              <button
                type="button"
                className="button button-quiet"
                disabled={!reequilibriumDraft.enabled}
                onClick={clearReequilibrium}
              >
                Limpar simulação
              </button>
            </div>
          </div>

          <p className="field-note">
            Quantifica a variação documentada de custos por componente (art. 25, § 5º, da Lei nº 14.133/2021). O motor
            não reconhece o direito: registre o fato imprevisível, a data e os documentos que instruem o processo.
          </p>

          <div className="form-grid">
            <Field
              label="Variação da mão de obra (%)"
              hint="Incide sobre o salário-base e as bases de adicionais informadas."
            >
              <div className="input-suffix">
                <input
                  type="number"
                  min="-99.99"
                  step="0.01"
                  value={reequilibriumDraft.laborVariation}
                  onChange={(event) =>
                    onReequilibriumChange({ enabled: true, laborVariation: event.target.value })
                  }
                />
                <span>%</span>
              </div>
            </Field>
            <Field label="Variação dos benefícios (%)" hint="Incide sobre VT, VA e coparticipação.">
              <div className="input-suffix">
                <input
                  type="number"
                  min="-99.99"
                  step="0.01"
                  value={reequilibriumDraft.benefitsVariation}
                  onChange={(event) =>
                    onReequilibriumChange({ enabled: true, benefitsVariation: event.target.value })
                  }
                />
                <span>%</span>
              </div>
            </Field>
            <Field label="Variação dos insumos (%)" hint="Incide sobre os preços unitários do Módulo 5.">
              <div className="input-suffix">
                <input
                  type="number"
                  min="-99.99"
                  step="0.01"
                  value={reequilibriumDraft.inputsVariation}
                  onChange={(event) =>
                    onReequilibriumChange({ enabled: true, inputsVariation: event.target.value })
                  }
                />
                <span>%</span>
              </div>
            </Field>
            <Field label="Meses retroativos">
              <input
                type="number"
                min="0"
                step="1"
                value={reequilibriumDraft.retroactiveMonths}
                onChange={(event) =>
                  onReequilibriumChange({
                    enabled: true,
                    retroactiveMonths: Math.max(0, Math.floor(Number(event.target.value) || 0)),
                  })
                }
              />
            </Field>
            <Field label="Causa declarada">
              <select
                value={reequilibriumDraft.cause}
                onChange={(event) => onReequilibriumChange({ enabled: true, cause: event.target.value })}
              >
                <option value="FATO_IMPREVISIVEL">Fato imprevisível</option>
                <option value="ALTERACAO_LEGAL">Alteração legal ou tributária</option>
                <option value="OUTRA">Outra causa documentada</option>
              </select>
            </Field>
          </div>

          <Field
            label="Memória / justificativa da revisão"
            hint="Registre o fato, a data e os documentos; o texto fica apenas nesta sessão."
          >
            <textarea
              rows={3}
              value={reequilibriumDraft.justification}
              onChange={(event) => onReequilibriumChange({ enabled: true, justification: event.target.value })}
              placeholder="Ex.: majoração de tributo pela LC nº 214/2025 a partir de 01/2027; documentos fiscais anexados."
            />
          </Field>

          {!reequilibriumDraft.enabled && (
            <div className="recomp-empty-state">
              Simulação pronta para preenchimento. Informe a variação percentual em qualquer componente para calcular o
              reequilíbrio por posto e por módulo.
            </div>
          )}

          {reequilibriumDraft.enabled && reequilibriumProjection && (
            <RecompositionSummary
              revisedLabel="Total revisado por mês"
              currentMonthlyTotal={reequilibriumProjection.currentMonthlyTotal}
              revisedMonthlyTotal={reequilibriumProjection.revisedMonthlyTotal}
              monthlyDifference={reequilibriumProjection.monthlyDifference}
              retroactiveMonths={reequilibriumProjection.retroactiveMonths}
              retroactiveDifference={reequilibriumProjection.retroactiveDifference}
              posts={reequilibriumProjection.posts}
              currentResult={reequilibriumProjection.currentResult}
              revisedResult={reequilibriumProjection.revisedResult}
              warnings={reequilibriumProjection.warnings}
              formatCurrency={formatCurrency}
            />
          )}

          {reequilibriumDraft.enabled && reequilibriumError && (
            <p className="field-error" role="alert">
              {reequilibriumError}
            </p>
          )}

          <RecompositionActions
            kind="reequilibrium"
            canApply={Boolean(reequilibriumDraft.enabled && reequilibriumProjection)}
            canExport={canExport}
            confirmingKind={confirmingKind}
            onRequestConfirm={setConfirmingKind}
            onCancelConfirm={() => setConfirmingKind(null)}
            onConfirmApply={handleConfirmApply}
            onExport={onExport}
            exporting={exporting}
            exportError={exportError}
          />
        </section>
      )}

      {area === "renewal" && (
        <section className="panel contract-tool-panel" aria-labelledby="renewal-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">APOIO CONTRATUAL</p>
              <h2 id="renewal-heading">Renovação (Ano 2+)</h2>
            </div>
            <span className="draft-tag">Projeção orientativa</span>
          </div>
          <div className="form-grid">
            <Field label="Ano projetado">
              <input
                type="number"
                min="2"
                step="1"
                value={renewalOptions.year ?? 2}
                onChange={(event) =>
                  onRenewalOptionsChange({ year: Math.max(2, Math.floor(Number(event.target.value) || 2)) })
                }
              />
            </Field>
            <Field label="Fator residual do aviso indenizado (%)">
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={Number(renewalOptions.residualIndemnifiedNoticeFactor ?? 0.1) * 100}
                onChange={(event) =>
                  onRenewalOptionsChange({
                    residualIndemnifiedNoticeFactor: String(
                      Math.max(0, Math.min(100, Number(event.target.value) || 0)) / 100,
                    ),
                  })
                }
              />
            </Field>
          </div>
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={renewalOptions.zeroWorkedNotice !== false}
              onChange={(event) => onRenewalOptionsChange({ zeroWorkedNotice: event.target.checked })}
            />
            <span>Expurgar aviso prévio trabalhado e reflexos configurados</span>
          </label>
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={renewalOptions.zeroAmortizableInputs !== false}
              onChange={(event) => onRenewalOptionsChange({ zeroAmortizableInputs: event.target.checked })}
            />
            <span>Expurgar equipamentos e insumos amortizáveis; preservar materiais e itens recorrentes</span>
          </label>
          {renewalProjection && (
            <>
              <div className="tool-result-grid" aria-live="polite">
                <div>
                  <span>Mensal base</span>
                  <strong>{formatCurrency(renewalProjection.baseMonthlyTotal)}</strong>
                </div>
                <div>
                  <span>Mensal renovado</span>
                  <strong>{formatCurrency(renewalProjection.renewedMonthlyTotal)}</strong>
                </div>
                <div>
                  <span>Economia mensal projetada</span>
                  <strong>{formatCurrency(renewalProjection.monthlyEconomy)}</strong>
                </div>
                <div>
                  <span>Economia anual projetada</span>
                  <strong>{formatCurrency(renewalProjection.annualEconomy)}</strong>
                </div>
              </div>
              <WarningList warnings={renewalProjection.warnings} />
            </>
          )}
          {renewalError && (
            <p className="field-error" role="alert">
              {renewalError}
            </p>
          )}
        </section>
      )}

      {area === "linked-account" && (
        <section className="panel contract-tool-panel" aria-labelledby="linked-account-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">APOIO CONTRATUAL E AUDITORIA</p>
              <h2 id="linked-account-heading">Conta-Depósito Vinculada</h2>
            </div>
            <span className="draft-tag">Provisão orientativa</span>
          </div>
          <p className="field-note">
            Composição baseada nos módulos calculados: 13º, férias + 1/3, multa do FGTS e taxa efetiva do Módulo 2.2.
            Confira o instrumento contratual e as regras aplicáveis.
          </p>
          {linkedAccount && (
            <>
              <div className="tool-result-grid">
                <div>
                  <span>Retenção mensal estimada</span>
                  <strong>{formatCurrency(linkedAccount.monthlyRetention)}</strong>
                </div>
                <div>
                  <span>Retenção anual estimada</span>
                  <strong>{formatCurrency(linkedAccount.annualRetention)}</strong>
                </div>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Posto</th>
                      <th>13º</th>
                      <th>Férias + 1/3</th>
                      <th>Multa FGTS</th>
                      <th>Taxa efetiva M2.2</th>
                      <th>Retenção mensal</th>
                      <th>Retenção anual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linkedAccount.posts.map((post) => (
                      <tr key={post.postId}>
                        <th>{post.code}</th>
                        <td>{formatCurrency(post.thirteenthSalary)}</td>
                        <td>{formatCurrency(post.vacationPlusThird)}</td>
                        <td>{formatCurrency(post.fgtsTerminationFine)}</td>
                        <td>
                          {(Number(post.module22EffectiveRate) * 100).toLocaleString("pt-BR", {
                            maximumFractionDigits: 4,
                          })}
                          %
                        </td>
                        <td>{formatCurrency(post.monthlyRetentionContract)}</td>
                        <td>{formatCurrency(post.annualRetentionContract)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <WarningList warnings={linkedAccount.warnings} />
            </>
          )}
          {result.status === "INVALID" && (
            <p className="field-error" role="alert">
              Corrija os dados inválidos da planilha base para calcular a provisão.
            </p>
          )}
        </section>
      )}
      {area === "linked-account" && (
        <FactGeneratorSection input={input} result={result} formatCurrency={formatCurrency} />
      )}
      <p className="autosave-note">Os dados desta ferramenta permanecem na sessão e não são gravados no PlanSnapshot.</p>
    </main>
  );
}
