"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { CalculationInput, CalculationResult } from "@/engine/types";
import type {
  ProposalAnalysisResult,
  ProposalFinding,
  ProposalPostEntry,
} from "@/engine/proposal-analysis";
import {
  analyzeProposal,
  buildDiligenceDraft,
  createProposalBaselineFromResult,
} from "../../dist/src/engine/index.js";
import { CurrencyInput } from "./currency-input";
import "./proposal-analysis-panel.css";

export interface ProposalAnalysisPanelProps {
  input: CalculationInput;
  result: CalculationResult;
  organizationName?: string;
  formatCurrency: (value: string) => string;
}

type EditableMonetaryField =
  | "salaryBase"
  | "module22Total"
  | "module23Total"
  | "module5Total"
  | "indirectAndProfitTotal"
  | "taxTotal"
  | "monthlyTotal";

function StatusIcon({ kind }: { kind: "ok" | "warn" | "critical" | "info" }) {
  if (kind === "ok") {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4" />
        <path d="M5.2 8.2L7.1 10.1L11 6.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "critical") {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 2.2L14.2 13.2H1.8L8 2.2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M8 6.2V9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="8" cy="11.5" r="0.8" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "warn") {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4" />
        <path d="M8 4.8V8.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="8" cy="11.1" r="0.85" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 7.2V11.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="4.9" r="0.85" fill="currentColor" />
    </svg>
  );
}

function severityMeta(severity: ProposalFinding["severity"]): {
  label: string;
  className: string;
  icon: "critical" | "warn" | "info";
} {
  if (severity === "CRITICAL") {
    return { label: "Crítico", className: "proposal-status-critical", icon: "critical" };
  }
  if (severity === "WARNING") {
    return { label: "Atenção", className: "proposal-status-warn", icon: "warn" };
  }
  return { label: "Info", className: "proposal-status-info", icon: "info" };
}

function overallStatusMeta(status: ProposalAnalysisResult["overallStatus"]): {
  label: string;
  className: string;
  icon: "ok" | "warn" | "critical";
} {
  if (status === "ACIMA_REFERENCIA") {
    return {
      label: "Acima da referência",
      className: "proposal-status-critical",
      icon: "critical",
    };
  }
  if (status === "DILIGENCIA_RECOMENDADA") {
    return {
      label: "Diligência recomendada",
      className: "proposal-status-warn",
      icon: "warn",
    };
  }
  return {
    label: "Conforme à referência",
    className: "proposal-status-ok",
    icon: "ok",
  };
}

function formatPercentPtBr(value: string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0,00%";
  const formatted = Math.abs(num).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (num < 0) return `-${formatted}%`;
  return `${formatted}%`;
}

export function ProposalAnalysisPanel({
  input,
  result,
  organizationName,
  formatCurrency,
}: ProposalAnalysisPanelProps) {
  const bidderId = useId();
  const cnpjId = useId();
  const thresholdId = useId();
  const draftId = useId();

  const contract = result.contracts[0];
  const postSignature = useMemo(
    () =>
      (contract?.posts ?? [])
        .map((post) => `${post.postId}:${post.contractCost}`)
        .join("|"),
    [contract],
  );

  const [bidderName, setBidderName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [thresholdInput, setThresholdInput] = useState("75");
  const [entries, setEntries] = useState<ProposalPostEntry[]>(() =>
    createProposalBaselineFromResult(input, result, 0),
  );
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    setEntries(createProposalBaselineFromResult(input, result, 0));
    setCustomDraft(null);
  }, [postSignature]);

  const parsedThreshold = useMemo(() => {
    const num = Number(thresholdInput.replace(",", "."));
    if (!Number.isFinite(num)) return 75;
    return Math.min(100, Math.max(1, num));
  }, [thresholdInput]);

  const analysis = useMemo(
    () =>
      analyzeProposal(input, result, entries, {
        bidderName,
        cnpj,
        inexequibilityThresholdPercent: parsedThreshold,
      }),
    [input, result, entries, bidderName, cnpj, parsedThreshold],
  );

  const generatedDraft = useMemo(
    () =>
      buildDiligenceDraft(analysis, {
        bidderName,
        cnpj,
        referenceDate: input.referenceDate,
        organizationName,
      }),
    [analysis, bidderName, cnpj, input.referenceDate, organizationName],
  );

  const draftValue = customDraft ?? generatedDraft;

  function applyPreset(kind: "equal" | "minus5" | "aggressive28") {
    if (kind === "equal") {
      setEntries(createProposalBaselineFromResult(input, result, 0));
    } else if (kind === "minus5") {
      setEntries(createProposalBaselineFromResult(input, result, 5));
    } else {
      const aggressive = createProposalBaselineFromResult(input, result, 28).map((item) => ({
        ...item,
        indirectAndProfitTotal: "0.00",
      }));
      setEntries(aggressive);
    }
    setCustomDraft(null);
    setCopyStatus("idle");
  }

  function updateEntryField(postId: string, field: EditableMonetaryField, value: string) {
    setEntries((prev) =>
      prev.map((item) => (item.postId === postId ? { ...item, [field]: value } : item)),
    );
    setCustomDraft(null);
    setCopyStatus("idle");
  }

  async function handleCopyDraft() {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(draftValue);
        setCopyStatus("copied");
        return;
      }
      setCopyStatus("error");
    } catch {
      setCopyStatus("error");
    }
  }

  const statusInfo = overallStatusMeta(analysis.overallStatus);
  const discountNum = Number(analysis.discountPercent);

  return (
    <main className="app-shell contract-tools-page">
      <section className="intro">
        <p className="eyebrow">JULGAMENTO E EXEQUIBILIDADE · RF04</p>
        <h1>Análise de propostas de licitantes</h1>
        <p>
          Compare os valores ofertados com a planilha de referência, identifique indícios de
          inexequibilidade ou inconsistências por posto e elabore a minuta de diligência para o
          processo.
        </p>
      </section>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">
          i
        </span>
        <p>
          <strong>Súmula TCU nº 262 — Sem desclassificação automática.</strong> Indícios de
          inexequibilidade (IN SEGES/ME nº 73/2022) ou divergências na composição de custos exigem
          diligência prévia para que a licitante demonstre a exequibilidade da proposta. Os dados
          desta análise ficam apenas na sessão atual.
        </p>
      </div>

      {!contract || contract.posts.length === 0 ? (
        <section className="panel contract-tool-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">PLANILHA DE REFERÊNCIA NECESSÁRIA</p>
              <h2>Nenhum posto calculado na planilha base</h2>
            </div>
            <span className="draft-tag">Aguardando referência</span>
          </div>
          <p className="field-note">
            Cadastre e calcule ao menos um posto na planilha de referência (Licitação) antes de
            comparar propostas de licitantes.
          </p>
        </section>
      ) : (
        <>
          <section className="panel contract-tool-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">PROPOSTA EM JULGAMENTO</p>
                <h2>Dados da licitante e patamar referencial</h2>
              </div>
              <span className="draft-tag">Apoio ao julgamento · sessão</span>
            </div>

            <div className="form-grid proposal-meta-grid">
              <div className="field">
                <label htmlFor={bidderId}>Razão social da licitante</label>
                <input
                  id={bidderId}
                  type="text"
                  value={bidderName}
                  placeholder="Ex.: Empresa Modelo Serviços Ltda."
                  onChange={(event) => {
                    setBidderName(event.target.value);
                    setCustomDraft(null);
                  }}
                />
                <small className="field-hint">
                  Preenchimento opcional para compor o cabeçalho da minuta de diligência.
                </small>
              </div>

              <div className="field">
                <label htmlFor={cnpjId}>CNPJ</label>
                <input
                  id={cnpjId}
                  type="text"
                  value={cnpj}
                  placeholder="00.000.000/0001-00"
                  onChange={(event) => {
                    setCnpj(event.target.value);
                    setCustomDraft(null);
                  }}
                />
                <small className="field-hint">Identificação da licitante no certame.</small>
              </div>

              <div className="field">
                <label htmlFor={thresholdId}>Patamar referencial de exequibilidade (%)</label>
                <div className="input-suffix">
                  <input
                    id={thresholdId}
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={thresholdInput}
                    onChange={(event) => {
                      setThresholdInput(event.target.value);
                      setCustomDraft(null);
                    }}
                  />
                  <span aria-hidden="true">%</span>
                </div>
                <small className="field-hint">
                  Padrão 75% (IN SEGES nº 73/2022). Editável conforme o edital.
                </small>
              </div>
            </div>

            <div className="proposal-shortcuts">
              <span className="proposal-shortcuts-label">Atalhos de preenchimento rápido:</span>
              <div className="proposal-shortcuts-buttons">
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => applyPreset("minus5")}
                >
                  Preencher com referência (-5%)
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => applyPreset("aggressive28")}
                >
                  Simular proposta agressiva (-28%)
                </button>
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => applyPreset("equal")}
                >
                  Igualar à referência
                </button>
              </div>
            </div>
          </section>

          <section className="panel contract-tool-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">COMPARATIVO CONSOLIDADO</p>
                <h2>Indicadores da proposta frente à referência</h2>
              </div>
              <span className={`proposal-status-pill ${statusInfo.className}`}>
                <StatusIcon kind={statusInfo.icon} />
                {statusInfo.label}
              </span>
            </div>

            <div className="tool-result-grid proposal-kpi-grid">
              <div>
                <span>Referência / mês</span>
                <strong>{formatCurrency(analysis.referenceMonthlyTotal)}</strong>
                <span className="proposal-kpi-sub">
                  Global ({analysis.durationMonths}m): {formatCurrency(analysis.referenceGlobalTotal)}
                </span>
              </div>

              <div>
                <span>Proposta / mês</span>
                <strong>{formatCurrency(analysis.proposalMonthlyTotal)}</strong>
                <span className="proposal-kpi-sub">
                  Global ({analysis.durationMonths}m): {formatCurrency(analysis.proposalGlobalTotal)}
                </span>
              </div>

              <div>
                <span>Desconto (%)</span>
                <strong>{formatPercentPtBr(analysis.discountPercent)}</strong>
                <span className="proposal-kpi-sub">
                  {discountNum < 0
                    ? "Acima do valor estimado"
                    : discountNum === 0
                      ? "Igual à referência"
                      : "Abaixo do valor estimado"}
                </span>
              </div>

              <div>
                <span>Patamar {analysis.inexequibilityThresholdPercent}% / mês</span>
                <strong>{formatCurrency(analysis.inexequibilityLimitMonthly)}</strong>
                <span className="proposal-kpi-sub">
                  Global: {formatCurrency(analysis.inexequibilityLimitGlobal)}
                </span>
              </div>

              <div>
                <span>Situação orientativa</span>
                <span className={`proposal-status-pill ${statusInfo.className}`}>
                  <StatusIcon kind={statusInfo.icon} />
                  {statusInfo.label}
                </span>
                <span className="proposal-kpi-sub">
                  {analysis.findings.length === 0
                    ? "Sem alertas automáticos"
                    : `${analysis.findings.length} achado(s) registrado(s)`}
                </span>
              </div>
            </div>
          </section>

          <section className="panel contract-tool-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">COMPOSIÇÃO POR POSTO</p>
                <h2>Valores ofertados pela licitante</h2>
              </div>
              <span className="draft-tag">{entries.length} posto(s)</span>
            </div>

            <p className="field-note">
              Informe os valores da proposta por posto (Salário-base unitário; demais colunas em
              valor mensal consolidado do posto). Os valores de referência aparecem abaixo de cada
              campo para comparação imediata.
            </p>

            <div className="table-scroll">
              <table className="proposal-table">
                <thead>
                  <tr>
                    <th scope="col">Posto</th>
                    <th scope="col">Salário-base</th>
                    <th scope="col">Encargos M2.2</th>
                    <th scope="col">Benefícios M2.3</th>
                    <th scope="col">Insumos M5</th>
                    <th scope="col">CI + Lucro</th>
                    <th scope="col">Tributos</th>
                    <th scope="col">Total mensal do posto</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => {
                    const comparison = analysis.posts.find((item) => item.postId === entry.postId);
                    return (
                      <tr key={entry.postId}>
                        <td className="proposal-post-cell">
                          <strong>
                            {entry.code} · {entry.role}
                          </strong>
                          {comparison && (
                            <small>
                              Qtd: {comparison.quantity} · Cob: {comparison.coverageFactor}
                            </small>
                          )}
                        </td>

                        <td className="proposal-cell-currency">
                          <CurrencyInput
                            id={`proposal-${entry.postId}-salary`}
                            value={entry.salaryBase}
                            onChange={(val) => updateEntryField(entry.postId, "salaryBase", val)}
                          />
                          {comparison && (
                            <span className="proposal-cell-ref">
                              Ref: {formatCurrency(comparison.referenceSalaryBase)}
                            </span>
                          )}
                        </td>

                        <td className="proposal-cell-currency">
                          <CurrencyInput
                            id={`proposal-${entry.postId}-m22`}
                            value={entry.module22Total}
                            onChange={(val) => updateEntryField(entry.postId, "module22Total", val)}
                          />
                          {comparison && (
                            <span className="proposal-cell-ref">
                              Ref: {formatCurrency(comparison.referenceModule22)}
                            </span>
                          )}
                        </td>

                        <td className="proposal-cell-currency">
                          <CurrencyInput
                            id={`proposal-${entry.postId}-m23`}
                            value={entry.module23Total}
                            onChange={(val) => updateEntryField(entry.postId, "module23Total", val)}
                          />
                          {comparison && (
                            <span className="proposal-cell-ref">
                              Ref: {formatCurrency(comparison.referenceModule23)}
                            </span>
                          )}
                        </td>

                        <td className="proposal-cell-currency">
                          <CurrencyInput
                            id={`proposal-${entry.postId}-m5`}
                            value={entry.module5Total}
                            onChange={(val) => updateEntryField(entry.postId, "module5Total", val)}
                          />
                          {comparison && (
                            <span className="proposal-cell-ref">
                              Ref: {formatCurrency(comparison.referenceModule5)}
                            </span>
                          )}
                        </td>

                        <td className="proposal-cell-currency">
                          <CurrencyInput
                            id={`proposal-${entry.postId}-margin`}
                            value={entry.indirectAndProfitTotal}
                            onChange={(val) =>
                              updateEntryField(entry.postId, "indirectAndProfitTotal", val)
                            }
                          />
                          {comparison && (
                            <span className="proposal-cell-ref">
                              Ref: {formatCurrency(comparison.referenceIndirectAndProfit)}
                            </span>
                          )}
                        </td>

                        <td className="proposal-cell-currency">
                          <CurrencyInput
                            id={`proposal-${entry.postId}-tax`}
                            value={entry.taxTotal}
                            onChange={(val) => updateEntryField(entry.postId, "taxTotal", val)}
                          />
                          {comparison && (
                            <span className="proposal-cell-ref">
                              Ref: {formatCurrency(comparison.referenceTax)}
                            </span>
                          )}
                        </td>

                        <td className="proposal-cell-currency">
                          <CurrencyInput
                            id={`proposal-${entry.postId}-total`}
                            value={entry.monthlyTotal}
                            onChange={(val) => updateEntryField(entry.postId, "monthlyTotal", val)}
                          />
                          {comparison && (
                            <span className="proposal-cell-ref">
                              Ref: {formatCurrency(comparison.referenceMonthlyTotal)}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel contract-tool-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">DIAGNÓSTICO ORIENTATIVO</p>
                <h2>Achados na análise da proposta</h2>
              </div>
              <span className="draft-tag">
                {analysis.findings.length === 0
                  ? "Sem achados"
                  : `${analysis.findings.length} ponto(s) para verificar`}
              </span>
            </div>

            {analysis.findings.length === 0 ? (
              <div className="proposal-findings-empty" role="status">
                <StatusIcon kind="ok" />
                <div>
                  <strong>Proposta sem indícios automáticos de inconsistência</strong>
                  <p>
                    O valor global está dentro da referência e acima do patamar de{" "}
                    {analysis.inexequibilityThresholdPercent}%, com pisos salariais, encargos,
                    margem e insumos compatíveis com os critérios verificados.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="proposal-findings-list">
                {analysis.findings.map((finding, index) => {
                  const meta = severityMeta(finding.severity);
                  return (
                    <li
                      key={`${finding.code}-${finding.postCode ?? index}`}
                      className="proposal-finding-item"
                    >
                      <div className="proposal-finding-header">
                        <span className={`proposal-status-pill ${meta.className}`}>
                          <StatusIcon kind={meta.icon} />
                          {meta.label}
                        </span>
                        {finding.postCode && (
                          <span className="proposal-post-badge">Posto {finding.postCode}</span>
                        )}
                        <span className="proposal-finding-title">{finding.title}</span>
                      </div>
                      <p className="proposal-finding-detail">{finding.detail}</p>
                      {finding.legalBasis && (
                        <p className="proposal-finding-basis">
                          <strong>Fundamento:</strong> {finding.legalBasis}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel contract-tool-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">INSTRUÇÃO PROCESSUAL · SEI / COMPRAS.GOV</p>
                <h2>Minuta de Diligência (Súmula TCU nº 262)</h2>
              </div>
              <div className="proposal-draft-actions">
                {copyStatus === "copied" && (
                  <span className="proposal-copy-feedback" role="status" aria-live="polite">
                    Minuta copiada
                  </span>
                )}
                {copyStatus === "error" && (
                  <span className="field-error" role="status" aria-live="polite">
                    Não foi possível copiar automaticamente. Selecione o texto abaixo.
                  </span>
                )}
                {customDraft !== null && (
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => {
                      setCustomDraft(null);
                      setCopyStatus("idle");
                    }}
                  >
                    Restaurar texto gerado
                  </button>
                )}
                <button
                  type="button"
                  className="button button-primary"
                  onClick={handleCopyDraft}
                >
                  Copiar minuta
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor={draftId}>Texto da minuta (editável antes da cópia)</label>
              <textarea
                id={draftId}
                className="proposal-draft-textarea"
                rows={14}
                value={draftValue}
                onChange={(event) => {
                  setCustomDraft(event.target.value);
                  setCopyStatus("idle");
                }}
              />
              <small className="field-hint">
                Revise prazos, número do processo SEI e itens solicitados antes do envio oficial no
                Compras.gov.br.
              </small>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
