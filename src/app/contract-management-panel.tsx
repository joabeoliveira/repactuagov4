"use client";

import { useMemo, useState } from "react";
import type { CalculationInput, CalculationResult, Warning } from "@/engine/types";
import type { AmendmentContractType } from "@/engine/contract-management";
import {
  Decimal,
  decimalString,
  DEFAULT_IMR_BANDS,
  calculateAmendment,
  calculateFactGenerator,
  calculateMonthlyMeasurement,
} from "../../dist/src/engine/index.js";
import "./contract-management-panel.css";

export interface ContractManagementPanelProps {
  area: "amendments" | "measurement";
  input: CalculationInput;
  result: CalculationResult;
  formatCurrency: (v: string) => string;
  onApplyAmendment?: (nextInput: CalculationInput) => void;
}

export interface FactGeneratorSectionProps {
  input: CalculationInput;
  result: CalculationResult;
  formatCurrency: (v: string) => string;
}

type LinkedMovementType = "RETENTION" | "RELEASE_VACATION" | "RELEASE_THIRTEENTH" | "RELEASE_TERMINATION";

interface LinkedMovementEntry {
  id: string;
  competence: string;
  type: LinkedMovementType;
  description: string;
  amount: string;
}

const MOVEMENT_LABELS: Record<LinkedMovementType, { label: string; sign: "+" | "-" }> = {
  RETENTION: { label: "Retenção mensal (depósito)", sign: "+" },
  RELEASE_VACATION: { label: "Liberação · Férias + 1/3", sign: "-" },
  RELEASE_THIRTEENTH: { label: "Liberação · 13º salário", sign: "-" },
  RELEASE_TERMINATION: { label: "Liberação · Rescisão / Multa FGTS", sign: "-" },
};

const AREA_HEADINGS: Record<ContractManagementPanelProps["area"], { eyebrow: string; title: string; description: string }> = {
  amendments: {
    eyebrow: "GESTÃO CONTRATUAL · RF08",
    title: "Alterações contratuais e termos aditivos",
    description:
      "Simule acréscimos e supressões de postos, confira o limite legal do art. 125 da Lei nº 14.133/2021 sem compensação indevida e aplique o aditivo à planilha base.",
  },
  measurement: {
    eyebrow: "GESTÃO CONTRATUAL · RF06",
    title: "Medição mensal, IMR e glosas",
    description:
      "Apure descontos proporcionais por faltas sem cobertura, aplique a faixa de desempenho do IMR e confira o valor líquido autorizado para faturamento.",
  },
};

function defaultCompetenceFromInput(input: CalculationInput): string {
  const ref = input.referenceDate?.trim() ?? "";
  return /^\d{4}-\d{2}/.test(ref) ? ref.slice(0, 7) : "2026-01";
}

function formatPtPercent(value: string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0,00%";
  return `${num.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

function formatQuantity(value: string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function parseSafeDecimal(raw: string): Decimal {
  try {
    const cleaned = raw.trim().replace(",", ".");
    if (!cleaned) return new Decimal(0);
    const parsed = new Decimal(cleaned);
    return parsed.isFinite() ? parsed : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

function StatusIcon({ kind }: { kind: "ok" | "warn" | "danger" }) {
  if (kind === "ok") {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2.5L14 13H2L8 2.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8 6.5V9.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="11.2" r="0.8" fill="currentColor" />
    </svg>
  );
}

function WarningList({ warnings }: { warnings: Warning[] }) {
  if (!warnings.length) return null;
  return (
    <details className="result-messages warning-messages">
      <summary>{warnings.length} alerta(s) orientativo(s) para conferir</summary>
      <ul>
        {warnings.map((warning, index) => (
          <li key={`${warning.code}-${warning.entityId ?? index}`}>{warning.message}</li>
        ))}
      </ul>
    </details>
  );
}

function deltaToneClass(value: string): string {
  const dec = parseSafeDecimal(value);
  if (dec.gt(0)) return "cm-delta-up";
  if (dec.lt(0)) return "cm-delta-down";
  return "cm-delta-zero";
}

function barFillTone(percent: string, limit: string): "ok" | "warn" | "danger" {
  const pct = parseSafeDecimal(percent);
  const lim = parseSafeDecimal(limit);
  if (pct.gt(lim)) return "danger";
  if (lim.gt(0) && pct.gte(lim.times("0.8"))) return "warn";
  return "ok";
}

function barWidthPercent(percent: string, limit: string): string {
  const pct = parseSafeDecimal(percent);
  const lim = parseSafeDecimal(limit);
  if (lim.lte(0) || pct.lte(0)) return "0%";
  const ratio = pct.div(lim).times(100);
  const capped = Decimal.min(ratio, new Decimal(100));
  return `${capped.toFixed(1)}%`;
}

export function ContractManagementPanel({
  area,
  input,
  result,
  formatCurrency,
  onApplyAmendment,
}: ContractManagementPanelProps) {
  const heading = AREA_HEADINGS[area];

  // Estado RF08 — Alterações Contratuais
  const [contractType, setContractType] = useState<AmendmentContractType>("SERVICOS_COMPRAS");
  const [quantityDeltaByPost, setQuantityDeltaByPost] = useState<Record<string, string>>({});
  const [justification, setJustification] = useState("");
  const [confirmingApply, setConfirmingApply] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  // Estado RF06 — Medição Mensal / IMR
  const [competence, setCompetence] = useState(() => defaultCompetenceFromInput(input));
  const [imrScore, setImrScore] = useState<number>(100);
  const [absencesByPost, setAbsencesByPost] = useState<Record<string, number>>({});

  const amendmentOutcome = useMemo(() => {
    if (area !== "amendments" || result.status === "INVALID") return { data: undefined, error: undefined };
    try {
      return {
        data: calculateAmendment(
          input,
          { contractType, quantityDeltaByPost, justification },
          result,
        ),
        error: undefined,
      };
    } catch (err) {
      return { data: undefined, error: err instanceof Error ? err.message : String(err) };
    }
  }, [area, contractType, input, justification, quantityDeltaByPost, result]);

  const measurementOutcome = useMemo(() => {
    if (area !== "measurement" || result.status === "INVALID") return { data: undefined, error: undefined };
    try {
      return {
        data: calculateMonthlyMeasurement(
          input,
          { competence, absencesByPost, imrScore },
          result,
        ),
        error: undefined,
      };
    } catch (err) {
      return { data: undefined, error: err instanceof Error ? err.message : String(err) };
    }
  }, [absencesByPost, area, competence, imrScore, input, result]);

  function updatePostDelta(postId: string, nextValue: string) {
    setAppliedNotice(null);
    setConfirmingApply(false);
    setQuantityDeltaByPost((prev) => ({ ...prev, [postId]: nextValue }));
  }

  function stepPostDelta(postId: string, currentQty: string, step: number) {
    const currentDelta = parseSafeDecimal(quantityDeltaByPost[postId] ?? "0");
    const minDelta = parseSafeDecimal(currentQty).negated();
    const nextDelta = Decimal.max(minDelta, currentDelta.plus(step));
    updatePostDelta(postId, nextDelta.toString());
  }

  function resetAmendment() {
    setQuantityDeltaByPost({});
    setJustification("");
    setConfirmingApply(false);
    setAppliedNotice(null);
  }

  function handleConfirmApply() {
    if (!amendmentOutcome.data || !onApplyAmendment) return;
    onApplyAmendment(amendmentOutcome.data.amendedInput);
    setConfirmingApply(false);
    setQuantityDeltaByPost({});
    setAppliedNotice("Termo aditivo aplicado à planilha base desta sessão.");
  }

  function updatePostAbsences(postId: string, raw: string) {
    const parsed = Number(raw);
    const safe = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    setAbsencesByPost((prev) => ({ ...prev, [postId]: safe }));
  }

  const hasAmendmentChanges = Object.values(quantityDeltaByPost).some((val) => !parseSafeDecimal(val).isZero());

  return (
    <main className="app-shell contract-tools-page">
      <section className="intro">
        <p className="eyebrow">{heading.eyebrow}</p>
        <h1>{heading.title}</h1>
        <p>{heading.description}</p>
      </section>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">
          i
        </span>
        <p>
          <strong>Simulação orientativa desta sessão.</strong> Os valores utilizam os parâmetros demonstrativos da
          planilha atual e não são homologados. Os dados ficam apenas nesta sessão até eventual aplicação na planilha
          base.
        </p>
      </div>

      {result.status === "INVALID" && (
        <section className="panel contract-tool-panel">
          <p className="field-error" role="alert">
            A planilha base possui pendências de validação. Corrija os dados na aba Licitação antes de simular a gestão
            contratual.
          </p>
        </section>
      )}

      {area === "amendments" && result.status !== "INVALID" && (
        <section className="panel contract-tool-panel cm-stack" aria-labelledby="amendments-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">TERMO ADITIVO · ART. 125 DA LEI Nº 14.133/2021</p>
              <h2 id="amendments-heading">Simulação de acréscimos e supressões de postos</h2>
            </div>
            <span className="draft-tag">Sem compensação · jurisprudência TCU</span>
          </div>

          <fieldset className="form-section">
            <legend>Tipo de objeto contratual (limite legal)</legend>
            <div className="cm-segmented" role="group" aria-label="Tipo de objeto contratual">
              <button
                type="button"
                className="cm-segmented-btn"
                aria-pressed={contractType === "SERVICOS_COMPRAS"}
                onClick={() => setContractType("SERVICOS_COMPRAS")}
              >
                Serviços e Compras (limite 25%)
              </button>
              <button
                type="button"
                className="cm-segmented-btn"
                aria-pressed={contractType === "REFORMA"}
                onClick={() => setContractType("REFORMA")}
              >
                Reforma de Edifício ou Equipamento (limite 50%)
              </button>
            </div>
          </fieldset>

          {amendmentOutcome.data && (
            <>
              <div className="cm-limit-box" aria-live="polite">
                <div className="cm-limit-header">
                  <h3>Enquadramento frente ao limite legal ({formatPtPercent(amendmentOutcome.data.legalLimitPercent)})</h3>
                  <span
                    className={`cm-status-pill ${
                      amendmentOutcome.data.withinLegalLimit ? "cm-status-pill--ok" : "cm-status-pill--danger"
                    }`}
                  >
                    <StatusIcon kind={amendmentOutcome.data.withinLegalLimit ? "ok" : "danger"} />
                    {amendmentOutcome.data.withinLegalLimit
                      ? `Dentro do limite legal (≤ ${formatPtPercent(amendmentOutcome.data.legalLimitPercent)})`
                      : `Acima do limite legal (> ${formatPtPercent(amendmentOutcome.data.legalLimitPercent)})`}
                  </span>
                </div>

                <div className="cm-bars-grid">
                  <div className="cm-bar-item">
                    <div className="cm-bar-meta">
                      <span>Acréscimo acumulado</span>
                      <strong>
                        {formatCurrency(amendmentOutcome.data.additionTotal)} (
                        {formatPtPercent(amendmentOutcome.data.additionPercent)})
                      </strong>
                    </div>
                    <div
                      className="cm-bar-track"
                      role="progressbar"
                      aria-label="Percentual de acréscimo acumulado"
                      aria-valuenow={Number(amendmentOutcome.data.additionPercent)}
                      aria-valuemin={0}
                      aria-valuemax={Number(amendmentOutcome.data.legalLimitPercent)}
                    >
                      <div
                        className={`cm-bar-fill cm-bar-fill--${barFillTone(
                          amendmentOutcome.data.additionPercent,
                          amendmentOutcome.data.legalLimitPercent,
                        )}`}
                        style={{
                          width: barWidthPercent(
                            amendmentOutcome.data.additionPercent,
                            amendmentOutcome.data.legalLimitPercent,
                          ),
                        }}
                      />
                    </div>
                  </div>

                  <div className="cm-bar-item">
                    <div className="cm-bar-meta">
                      <span>Supressão acumulada</span>
                      <strong>
                        {formatCurrency(amendmentOutcome.data.suppressionTotal)} (
                        {formatPtPercent(amendmentOutcome.data.suppressionPercent)})
                      </strong>
                    </div>
                    <div
                      className="cm-bar-track"
                      role="progressbar"
                      aria-label="Percentual de supressão acumulada"
                      aria-valuenow={Number(amendmentOutcome.data.suppressionPercent)}
                      aria-valuemin={0}
                      aria-valuemax={Number(amendmentOutcome.data.legalLimitPercent)}
                    >
                      <div
                        className={`cm-bar-fill cm-bar-fill--${barFillTone(
                          amendmentOutcome.data.suppressionPercent,
                          amendmentOutcome.data.legalLimitPercent,
                        )}`}
                        style={{
                          width: barWidthPercent(
                            amendmentOutcome.data.suppressionPercent,
                            amendmentOutcome.data.legalLimitPercent,
                          ),
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="tool-result-grid" aria-live="polite">
                <div>
                  <span>Valor base mensal</span>
                  <strong>{formatCurrency(amendmentOutcome.data.baseMonthlyTotal)}</strong>
                </div>
                <div>
                  <span>Novo valor mensal</span>
                  <strong>{formatCurrency(amendmentOutcome.data.amendedMonthlyTotal)}</strong>
                </div>
                <div>
                  <span>Impacto mensal líquido</span>
                  <strong>{formatCurrency(amendmentOutcome.data.monthlyDifference)}</strong>
                </div>
                <div>
                  <span>Impacto anual (12 meses)</span>
                  <strong>{formatCurrency(amendmentOutcome.data.annualDifference)}</strong>
                </div>
              </div>

              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Posto</th>
                      <th>Qtde atual</th>
                      <th>Ajuste (+/- postos)</th>
                      <th>Nova qtde</th>
                      <th>Valor atual/mês</th>
                      <th>Novo valor/mês</th>
                      <th>Impacto mensal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {amendmentOutcome.data.posts.map((post) => {
                      const rawDelta = quantityDeltaByPost[post.postId] ?? "0";
                      return (
                        <tr key={post.postId}>
                          <th>
                            <span className="cm-post-title">{post.code}</span>
                            <span className="cm-post-meta">{post.role}</span>
                          </th>
                          <td className="cm-num">{formatQuantity(post.currentQuantity)}</td>
                          <td>
                            <div className="cm-delta-controls">
                              <button
                                type="button"
                                className="cm-step-btn"
                                aria-label={`Reduzir 1 posto em ${post.code}`}
                                onClick={() => stepPostDelta(post.postId, post.currentQuantity, -1)}
                              >
                                −
                              </button>
                              <input
                                type="number"
                                step="1"
                                className="cm-compact-input"
                                aria-label={`Ajuste de quantidade do posto ${post.code}`}
                                value={rawDelta}
                                onChange={(event) => updatePostDelta(post.postId, event.target.value)}
                              />
                              <button
                                type="button"
                                className="cm-step-btn"
                                aria-label={`Acrescentar 1 posto em ${post.code}`}
                                onClick={() => stepPostDelta(post.postId, post.currentQuantity, 1)}
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="cm-num">{formatQuantity(post.newQuantity)}</td>
                          <td className="cm-num">{formatCurrency(post.currentMonthly)}</td>
                          <td className="cm-num">{formatCurrency(post.amendedMonthly)}</td>
                          <td className={`cm-num ${deltaToneClass(post.monthlyDifference)}`}>
                            {formatCurrency(post.monthlyDifference)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <label className="field">
                <span>Justificativa técnica e administrativa do termo aditivo</span>
                <textarea
                  className="cm-textarea"
                  value={justification}
                  onChange={(event) => setJustification(event.target.value)}
                  placeholder="Ex.: Ampliação do atendimento presencial na unidade central, demandando acréscimo de 1 posto de recepção."
                />
                <small className="field-hint">
                  Campo orientativo para instrução do processo administrativo; não bloqueia a simulação.
                </small>
              </label>

              {appliedNotice && (
                <p className="cm-status-pill cm-status-pill--ok" role="status">
                  <StatusIcon kind="ok" />
                  {appliedNotice}
                </p>
              )}

              {confirmingApply && (
                <div className="cm-confirm-bar" role="region" aria-label="Confirmação do termo aditivo">
                  <p>
                    <strong>Confirmar alteração na planilha base?</strong> As novas quantidades de postos substituirão o
                    cenário atual desta sessão.
                  </p>
                  <div className="cm-actions-group">
                    <button type="button" className="button button-secondary" onClick={() => setConfirmingApply(false)}>
                      Cancelar
                    </button>
                    <button type="button" className="button button-primary" onClick={handleConfirmApply}>
                      Confirmar aplicação
                    </button>
                  </div>
                </div>
              )}

              <div className="cm-actions-row">
                <button type="button" className="button button-secondary" onClick={resetAmendment} disabled={!hasAmendmentChanges && !justification}>
                  Limpar ajustes
                </button>
                <button
                  type="button"
                  className="button button-primary"
                  disabled={!onApplyAmendment || !hasAmendmentChanges}
                  onClick={() => setConfirmingApply(true)}
                >
                  Aplicar termo aditivo à planilha base
                </button>
              </div>

              <WarningList warnings={amendmentOutcome.data.warnings} />
            </>
          )}

          {amendmentOutcome.error && (
            <p className="field-error" role="alert">
              Não foi possível simular o termo aditivo: {amendmentOutcome.error}
            </p>
          )}
        </section>
      )}

      {area === "measurement" && result.status !== "INVALID" && (
        <section className="panel contract-tool-panel cm-stack" aria-labelledby="measurement-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">FISCALIZAÇÃO E ATESTE · IMR E FALTAS</p>
              <h2 id="measurement-heading">Apuração mensal de faturamento</h2>
            </div>
            {measurementOutcome.data && (
              <span
                className={`cm-status-pill ${
                  Number(measurementOutcome.data.imrGlosaPercent) === 0
                    ? "cm-status-pill--ok"
                    : Number(measurementOutcome.data.imrGlosaPercent) >= 10
                      ? "cm-status-pill--danger"
                      : "cm-status-pill--warn"
                }`}
              >
                <StatusIcon
                  kind={
                    Number(measurementOutcome.data.imrGlosaPercent) === 0
                      ? "ok"
                      : Number(measurementOutcome.data.imrGlosaPercent) >= 10
                        ? "danger"
                        : "warn"
                  }
                />
                {measurementOutcome.data.appliedBand.label} ({formatPtPercent(measurementOutcome.data.imrGlosaPercent)})
              </span>
            )}
          </div>

          <div className="form-grid">
            <label className="field">
              <span>Competência (AAAA-MM)</span>
              <input
                type="month"
                value={competence}
                onChange={(event) => setCompetence(event.target.value)}
              />
              <small className="field-hint">Mês de referência da prestação dos serviços para conferência da NF.</small>
            </label>

            <label className="field">
              <span>Pontuação do IMR (0 a 100 pontos)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={imrScore}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setImrScore(Number.isFinite(next) ? Math.max(0, Math.min(100, next)) : 0);
                }}
              />
              <small className="field-hint">
                Faixas padrão: ≥ 90 (0%), 80–89 (2%), 70–79 (5%), &lt; 70 (10%).
              </small>
            </label>
          </div>

          <div className="cm-imr-bands" role="group" aria-label="Atalhos de pontuação por faixa de IMR">
            {DEFAULT_IMR_BANDS.map((band) => {
              const isActive = measurementOutcome.data?.appliedBand.minScore === band.minScore;
              const targetScore = band.minScore === 0 ? 65 : band.minScore;
              return (
                <button
                  key={band.minScore}
                  type="button"
                  className={`cm-imr-chip ${isActive ? "cm-imr-chip--active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => setImrScore(targetScore)}
                >
                  {band.minScore === 0 ? "< 70 pts" : `≥ ${band.minScore} pts`} · {band.label} (
                  {formatPtPercent(band.glosaPercent)})
                </button>
              );
            })}
          </div>

          {measurementOutcome.data && (
            <>
              <div className="tool-result-grid" aria-live="polite">
                <div>
                  <span>Contratado/mês</span>
                  <strong>{formatCurrency(measurementOutcome.data.contractedMonthlyTotal)}</strong>
                </div>
                <div>
                  <span>Desconto por faltas</span>
                  <strong>{formatCurrency(measurementOutcome.data.totalAbsenceDiscount)}</strong>
                </div>
                <div>
                  <span>Glosa IMR ({formatPtPercent(measurementOutcome.data.imrGlosaPercent)})</span>
                  <strong>{formatCurrency(measurementOutcome.data.imrGlosaTotal)}</strong>
                </div>
                <div>
                  <span>Valor líquido a faturar</span>
                  <strong>{formatCurrency(measurementOutcome.data.netInvoiceTotal)}</strong>
                </div>
              </div>

              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Posto</th>
                      <th>Qtde</th>
                      <th>Contratado/mês</th>
                      <th>Diária/posto</th>
                      <th>Faltas sem cobertura (dias)</th>
                      <th>Desconto faltas</th>
                      <th>Subtotal</th>
                      <th>Glosa IMR</th>
                      <th>Líquido do posto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {measurementOutcome.data.posts.map((post) => (
                      <tr key={post.postId}>
                        <th>
                          <span className="cm-post-title">{post.code}</span>
                          <span className="cm-post-meta">{post.role}</span>
                        </th>
                        <td className="cm-num">{formatQuantity(post.quantity)}</td>
                        <td className="cm-num">{formatCurrency(post.contractedMonthly)}</td>
                        <td className="cm-num">{formatCurrency(post.dailyRatePerPost)}</td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            className="cm-compact-input"
                            aria-label={`Dias de falta sem cobertura no posto ${post.code}`}
                            value={absencesByPost[post.postId] ?? 0}
                            onChange={(event) => updatePostAbsences(post.postId, event.target.value)}
                          />
                        </td>
                        <td className="cm-num">{formatCurrency(post.absenceDiscount)}</td>
                        <td className="cm-num">{formatCurrency(post.subtotalAfterAbsences)}</td>
                        <td className="cm-num">{formatCurrency(post.imrGlosaValue)}</td>
                        <td className="cm-num">
                          <strong>{formatCurrency(post.netInvoicePost)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <section className="cm-invoice-box" aria-labelledby="invoice-check-heading">
                <div className="cm-invoice-header">
                  <h3 id="invoice-check-heading">
                    Quadro para conferência da Nota Fiscal · Competência {measurementOutcome.data.competence || "não informada"}
                  </h3>
                  <span className="draft-tag">Ateste orientativo</span>
                </div>
                <dl className="cm-invoice-rows">
                  <div className="cm-invoice-row">
                    <dt>Valor mensal contratado ({measurementOutcome.data.workingDaysPerMonth} dias úteis/mês)</dt>
                    <dd>{formatCurrency(measurementOutcome.data.contractedMonthlyTotal)}</dd>
                  </div>
                  <div className="cm-invoice-row">
                    <dt>(−) Desconto proporcional por faltas sem reposição</dt>
                    <dd>{formatCurrency(measurementOutcome.data.totalAbsenceDiscount)}</dd>
                  </div>
                  <div className="cm-invoice-row">
                    <dt>(=) Subtotal após faltas</dt>
                    <dd>{formatCurrency(measurementOutcome.data.subtotalAfterAbsences)}</dd>
                  </div>
                  <div className="cm-invoice-row">
                    <dt>
                      (−) Glosa IMR · {measurementOutcome.data.imrScore} pts ({measurementOutcome.data.appliedBand.label} ·{" "}
                      {formatPtPercent(measurementOutcome.data.imrGlosaPercent)})
                    </dt>
                    <dd>{formatCurrency(measurementOutcome.data.imrGlosaTotal)}</dd>
                  </div>
                  <div className="cm-invoice-row cm-invoice-row--total">
                    <dt>(=) Valor líquido autorizado para faturamento</dt>
                    <dd>{formatCurrency(measurementOutcome.data.netInvoiceTotal)}</dd>
                  </div>
                </dl>
              </section>

              <WarningList warnings={measurementOutcome.data.warnings} />
            </>
          )}

          {measurementOutcome.error && (
            <p className="field-error" role="alert">
              Não foi possível apurar a medição mensal: {measurementOutcome.error}
            </p>
          )}
        </section>
      )}

      <p className="autosave-note">Os dados desta ferramenta permanecem apenas nesta sessão.</p>
    </main>
  );
}

export function FactGeneratorSection({ input, result, formatCurrency }: FactGeneratorSectionProps) {
  const [viewMode, setViewMode] = useState<"compare" | "linked" | "fact">("compare");

  const outcome = useMemo(() => {
    if (result.status === "INVALID") return { data: undefined, error: undefined };
    try {
      return { data: calculateFactGenerator(input, result), error: undefined };
    } catch (err) {
      return { data: undefined, error: err instanceof Error ? err.message : String(err) };
    }
  }, [input, result]);

  // Estado do simulador interativo de movimentação da Conta Vinculada (sessão)
  const [entryCompetence, setEntryCompetence] = useState(() => defaultCompetenceFromInput(input));
  const [entryType, setEntryType] = useState<LinkedMovementType>("RETENTION");
  const [entryAmount, setEntryAmount] = useState<string>("");
  const [entryDescription, setEntryDescription] = useState<string>("");
  const [entries, setEntries] = useState<LinkedMovementEntry[]>([]);

  const ledgerSummary = useMemo(() => {
    let totalIn = new Decimal(0);
    let totalOut = new Decimal(0);
    let running = new Decimal(0);
    const rows = entries.map((entry) => {
      const val = parseSafeDecimal(entry.amount);
      const isCredit = entry.type === "RETENTION";
      if (isCredit) {
        totalIn = totalIn.plus(val);
        running = running.plus(val);
      } else {
        totalOut = totalOut.plus(val);
        running = running.minus(val);
      }
      return {
        ...entry,
        isCredit,
        formattedAmount: decimalString(val),
        runningBalance: decimalString(running),
        isNegativeBalance: running.isNegative(),
      };
    });
    return {
      rows,
      totalIn: decimalString(totalIn),
      totalOut: decimalString(totalOut),
      balance: decimalString(running),
      isNegativeBalance: running.isNegative(),
    };
  }, [entries]);

  function addMonthlyRetentionShortcut() {
    if (!outcome.data) return;
    const nextEntry: LinkedMovementEntry = {
      id: `mov-${Date.now()}-${entries.length + 1}`,
      competence: entryCompetence || defaultCompetenceFromInput(input),
      type: "RETENTION",
      description: "Retenção mensal provisionada da folha",
      amount: outcome.data.linkedAccountMonthlyTotal,
    };
    setEntries((prev) => [...prev, nextEntry]);
  }

  function handleAddMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fallbackAmount = entryType === "RETENTION" ? (outcome.data?.linkedAccountMonthlyTotal ?? "0.00") : "0.00";
    const parsed = parseSafeDecimal(entryAmount || fallbackAmount);
    if (parsed.lte(0)) return;
    const nextEntry: LinkedMovementEntry = {
      id: `mov-${Date.now()}-${entries.length + 1}`,
      competence: entryCompetence || defaultCompetenceFromInput(input),
      type: entryType,
      description: entryDescription.trim() || MOVEMENT_LABELS[entryType].label,
      amount: decimalString(parsed),
    };
    setEntries((prev) => [...prev, nextEntry]);
    setEntryAmount("");
    setEntryDescription("");
  }

  function removeEntry(id: string) {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  }

  if (result.status === "INVALID") {
    return null;
  }

  return (
    <section className="panel contract-tool-panel cm-stack" aria-labelledby="fact-generator-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">RF05 · ART. 121, § 3º, LEI Nº 14.133/2021</p>
          <h2 id="fact-generator-heading">Conta-Depósito Vinculada × Pagamento pelo Fato Gerador</h2>
        </div>
        <span className="draft-tag">Comparativo orientativo · sessão</span>
      </div>

      <p className="field-note">
        Compare o desembolso mensal integral com retenção em Conta Vinculada frente ao modelo de Pagamento pelo Fato
        Gerador, em que parcelas eventuais (13º, férias + 1/3, provisões de rescisão e reposição de ausências) só são
        pagas quando o fato ocorre e é comprovado.
      </p>

      <div className="cm-segmented" role="group" aria-label="Modo de visualização do comparativo">
        <button
          type="button"
          className="cm-segmented-btn"
          aria-pressed={viewMode === "compare"}
          onClick={() => setViewMode("compare")}
        >
          Comparativo lado a lado
        </button>
        <button
          type="button"
          className="cm-segmented-btn"
          aria-pressed={viewMode === "linked"}
          onClick={() => setViewMode("linked")}
        >
          Foco: Conta Vinculada
        </button>
        <button
          type="button"
          className="cm-segmented-btn"
          aria-pressed={viewMode === "fact"}
          onClick={() => setViewMode("fact")}
        >
          Foco: Fato Gerador
        </button>
      </div>

      {outcome.data && (
        <>
          <div className="cm-compare-grid" aria-live="polite">
            {(viewMode === "compare" || viewMode === "linked") && (
              <div className={`cm-compare-card ${viewMode === "linked" ? "cm-compare-card--highlight" : ""}`}>
                <h3>Conta-Depósito Vinculada</h3>
                <span className="cm-compare-value">{formatCurrency(outcome.data.totalMonthly)} / mês</span>
                <p>
                  Desembolso mensal integral (100% da planilha), com retenção provisionada estimada de{" "}
                  <strong className="cm-mono">{formatCurrency(outcome.data.linkedAccountMonthlyTotal)}/mês</strong> (
                  <span className="cm-mono">{formatCurrency(outcome.data.linkedAccountAnnualTotal)}/ano</span>).
                </p>
              </div>
            )}

            {(viewMode === "compare" || viewMode === "fact") && (
              <div className={`cm-compare-card ${viewMode === "fact" ? "cm-compare-card--highlight" : ""}`}>
                <h3>Pagamento pelo Fato Gerador</h3>
                <span className="cm-compare-value">{formatCurrency(outcome.data.fixedMonthlyTotal)} / mês (fixo)</span>
                <p>
                  Parcelas eventuais sob demanda de{" "}
                  <strong className="cm-mono">{formatCurrency(outcome.data.variableMonthlyTotal)}/mês</strong> (
                  {formatPtPercent(outcome.data.variableSharePercent)} do contrato). Economia máxima de fluxo de caixa em
                  12 meses:{" "}
                  <strong className="cm-mono">{formatCurrency(outcome.data.maxAnnualCashFlowSavings)}</strong>.
                </p>
              </div>
            )}
          </div>

          <div className="tool-result-grid">
            <div>
              <span>Parcela fixa mensal (Fato Gerador)</span>
              <strong>{formatCurrency(outcome.data.fixedMonthlyTotal)}</strong>
            </div>
            <div>
              <span>Parcelas eventuais sob demanda/mês</span>
              <strong>{formatCurrency(outcome.data.variableMonthlyTotal)}</strong>
            </div>
            <div>
              <span>Retenção Conta Vinculada/mês</span>
              <strong>{formatCurrency(outcome.data.linkedAccountMonthlyTotal)}</strong>
            </div>
            <div>
              <span>Economia máx. de caixa (12 meses)</span>
              <strong>{formatCurrency(outcome.data.maxAnnualCashFlowSavings)}</strong>
            </div>
          </div>

          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Posto</th>
                  <th>Total mensal</th>
                  <th>Parcela fixa mensal</th>
                  <th>Parcelas eventuais/mês</th>
                  <th>Retenção Conta Vinculada</th>
                  <th>Economia máx./ano</th>
                </tr>
              </thead>
              <tbody>
                {outcome.data.posts.map((post) => (
                  <tr key={post.postId}>
                    <th>
                      <span className="cm-post-title">{post.code}</span>
                      <span className="cm-post-meta">{post.role}</span>
                    </th>
                    <td className="cm-num">{formatCurrency(post.totalMonthly)}</td>
                    <td className="cm-num">{formatCurrency(post.fixedMonthly)}</td>
                    <td className="cm-num">{formatCurrency(post.variableMonthly)}</td>
                    <td className="cm-num">{formatCurrency(post.linkedAccountMonthly)}</td>
                    <td className="cm-num">{formatCurrency(post.variableAnnual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <fieldset className="form-section cm-stack">
            <legend>Simulador de movimentação da Conta Vinculada (sessão)</legend>
            <p className="field-note">
              Registre retenções mensais e liberações (férias, 13º ou rescisão) para acompanhar o saldo acumulado da
              conta vinculada nesta sessão.
            </p>

            <form className="cm-ledger-form" onSubmit={handleAddMovement}>
              <label className="field">
                <span>Competência</span>
                <input
                  type="month"
                  value={entryCompetence}
                  onChange={(event) => setEntryCompetence(event.target.value)}
                />
              </label>

              <label className="field">
                <span>Tipo de movimentação</span>
                <select
                  value={entryType}
                  onChange={(event) => setEntryType(event.target.value as LinkedMovementType)}
                >
                  <option value="RETENTION">Retenção mensal (+)</option>
                  <option value="RELEASE_VACATION">Liberação · Férias + 1/3 (−)</option>
                  <option value="RELEASE_THIRTEENTH">Liberação · 13º salário (−)</option>
                  <option value="RELEASE_TERMINATION">Liberação · Rescisão / Multa FGTS (−)</option>
                </select>
              </label>

              <label className="field">
                <span>Valor (R$)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={entryAmount}
                  onChange={(event) => setEntryAmount(event.target.value)}
                  placeholder={outcome.data.linkedAccountMonthlyTotal}
                />
              </label>

              <label className="field">
                <span>Observação (opcional)</span>
                <input
                  type="text"
                  value={entryDescription}
                  onChange={(event) => setEntryDescription(event.target.value)}
                  placeholder="Ex.: Liberação férias 1º semestre"
                />
              </label>

              <button type="submit" className="button button-primary">
                Registrar lançamento
              </button>
            </form>

            <div className="cm-actions-group">
              <button type="button" className="button button-secondary" onClick={addMonthlyRetentionShortcut}>
                + Lançar retenção mensal ({formatCurrency(outcome.data.linkedAccountMonthlyTotal)})
              </button>
              {entries.length > 0 && (
                <button type="button" className="button button-secondary" onClick={() => setEntries([])}>
                  Limpar extrato
                </button>
              )}
            </div>

            <div className="tool-result-grid" aria-live="polite">
              <div>
                <span>Total retido (+)</span>
                <strong>{formatCurrency(ledgerSummary.totalIn)}</strong>
              </div>
              <div>
                <span>Total liberado (−)</span>
                <strong>{formatCurrency(ledgerSummary.totalOut)}</strong>
              </div>
              <div>
                <span>Saldo acumulado na conta</span>
                <strong className={ledgerSummary.isNegativeBalance ? "cm-ledger-negative" : undefined}>
                  {formatCurrency(ledgerSummary.balance)}
                </strong>
              </div>
            </div>

            {ledgerSummary.isNegativeBalance && (
              <p className="field-error" role="alert">
                O saldo simulado ficou negativo: as liberações registradas superam as retenções acumuladas.
              </p>
            )}

            {ledgerSummary.rows.length > 0 ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Competência</th>
                      <th>Tipo</th>
                      <th>Descrição</th>
                      <th>Entrada (+)</th>
                      <th>Saída (−)</th>
                      <th>Saldo acumulado</th>
                      <th>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerSummary.rows.map((row) => (
                      <tr key={row.id}>
                        <th className="cm-mono">{row.competence}</th>
                        <td>{MOVEMENT_LABELS[row.type].label}</td>
                        <td>{row.description}</td>
                        <td className="cm-num cm-ledger-in">{row.isCredit ? formatCurrency(row.formattedAmount) : "—"}</td>
                        <td className="cm-num cm-ledger-out">{!row.isCredit ? formatCurrency(row.formattedAmount) : "—"}</td>
                        <td className={`cm-num ${row.isNegativeBalance ? "cm-ledger-negative" : ""}`}>
                          {formatCurrency(row.runningBalance)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="cm-link-btn"
                            onClick={() => removeEntry(row.id)}
                          >
                            Remover
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="field-hint">
                Nenhum lançamento registrado nesta sessão. Use &ldquo;Lançar retenção mensal&rdquo; ou preencha o
                formulário acima para simular o extrato da conta vinculada.
              </p>
            )}
          </fieldset>

          <WarningList warnings={outcome.data.warnings} />
        </>
      )}

      {outcome.error && (
        <p className="field-error" role="alert">
          Não foi possível calcular o comparativo Fato Gerador: {outcome.error}
        </p>
      )}
    </section>
  );
}
