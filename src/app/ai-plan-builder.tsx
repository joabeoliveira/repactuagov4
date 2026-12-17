"use client";

import { Fragment, useId, useState } from "react";
import type { PostInput } from "@/engine/types";
import type { PlanDraft, PlanDraftPost } from "@/server/plan-draft";
import { formatCurrency } from "./currency-input";
import {
  convertPlanDraftToPosts,
  formatInputCategoryLabel,
  formatScheduleLabel,
} from "./plan-draft-apply";
import "./ai-plan-builder.css";

export type AIPlanBuilderProps = {
  referenceDate: string;
  municipality?: string;
  currentPostCount: number;
  onApply: (posts: PostInput[], mode: "replace" | "append", notes: string[]) => void;
};

const EXAMPLE_PROMPTS = [
  "10 serventes de limpeza 44h e 1 encarregado em Salvador-BA, com insalubridade em banheiros",
  "4 postos de vigilância patrimonial desarmada 12x36 diurno e noturno em Brasília-DF",
  "3 recepcionistas e 2 assistentes administrativos 44h seg–sex em Belo Horizonte-MG",
  "2 copeiras e 1 garçom 44h em São Paulo-SP",
];

const SCHEDULE_DEFAULT_COVERAGE: Record<string, string> = {
  "40H_SEG_SEX": "1",
  "44H_SEG_SEX": "1",
  "44H_SEG_SAB": "1",
  "12X36_DIURNO": "2",
  "12X36_NOTURNO": "2",
  POSTO_24H: "4",
  PERSONALIZADA: "1",
};

function formatAllowancesSummary(post: PlanDraftPost): string {
  const parts: string[] = [];
  const insal = Number(post.insalubrityRate);
  const danger = Number(post.dangerRate);
  const night = Number(post.nightRate);
  if (insal > 0) parts.push(`Insal. ${Math.round(insal * 100)}%`);
  if (danger > 0) parts.push(`Peric. ${Math.round(danger * 100)}%`);
  if (night > 0) parts.push(`Not. ${Math.round(night * 100)}%`);
  return parts.length > 0 ? parts.join(" · ") : "Sem adicionais";
}

export function AIPlanBuilder({
  referenceDate,
  municipality = "",
  currentPostCount,
  onApply,
}: AIPlanBuilderProps) {
  const baseId = useId();
  const [description, setDescription] = useState("");
  const [localMunicipality, setLocalMunicipality] = useState(municipality);
  const [localReferenceDate, setLocalReferenceDate] = useState(referenceDate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [applyFeedback, setApplyFeedback] = useState("");
  const [providerName, setProviderName] = useState("");
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [expandedIndices, setExpandedIndices] = useState<number[]>([]);

  const trimmedLength = description.trim().length;
  const canGenerate = !busy && trimmedLength >= 5 && description.length <= 1200;

  async function handleGenerate() {
    if (!canGenerate) return;
    setBusy(true);
    setError("");
    setApplyFeedback("");
    setDraft(null);
    setProviderName("");
    setSelectedIndices([]);
    setExpandedIndices([]);

    try {
      const response = await fetch("/api/ai/plan-draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          municipality: localMunicipality.trim() || undefined,
          referenceDate: /^\d{4}-\d{2}-\d{2}$/.test(localReferenceDate) ? localReferenceDate : undefined,
        }),
      });
      const data = (await response.json()) as { provider?: string; draft?: PlanDraft; error?: string };
      if (!response.ok || !data.draft) {
        throw new Error(data.error || "Não foi possível gerar a proposta da planilha.");
      }
      setDraft(data.draft);
      setProviderName(data.provider || "IA");
      setSelectedIndices(data.draft.posts.map((_, index) => index));
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Falha ao consultar a IA. Tente novamente com mais detalhes.",
      );
    } finally {
      setBusy(false);
    }
  }

  function togglePostSelection(index: number) {
    setSelectedIndices((current) =>
      current.includes(index) ? current.filter((item) => item !== index) : [...current, index].sort((a, b) => a - b),
    );
  }

  function toggleAllSelection() {
    if (!draft) return;
    if (selectedIndices.length === draft.posts.length) {
      setSelectedIndices([]);
    } else {
      setSelectedIndices(draft.posts.map((_, index) => index));
    }
  }

  function toggleInputsExpanded(index: number) {
    setExpandedIndices((current) =>
      current.includes(index) ? current.filter((item) => item !== index) : [...current, index],
    );
  }

  function handleApply(mode: "replace" | "append") {
    if (!draft || selectedIndices.length === 0) return;
    const acceptedDraftPosts = selectedIndices
      .map((index) => draft.posts[index])
      .filter((post): post is PlanDraftPost => Boolean(post));

    const convertedPosts = convertPlanDraftToPosts(acceptedDraftPosts, {
      appliedDate: localReferenceDate || referenceDate,
    });
    onApply(convertedPosts, mode, draft.notes);
    setApplyFeedback(
      mode === "replace"
        ? `${convertedPosts.length} posto(s) aplicado(s) em substituição à planilha atual. Revise salários, adicionais e insumos.`
        : `${convertedPosts.length} posto(s) acrescentado(s) à planilha atual. Revise salários, adicionais e insumos.`,
    );
  }

  const allSelected = draft !== null && draft.posts.length > 0 && selectedIndices.length === draft.posts.length;

  return (
    <section className="ai-plan-builder" aria-label="Montar PCFP com inteligência artificial">
      <div className="ai-plan-builder-header">
        <div>
          <h2 className="ai-plan-builder-title">Montar PCFP com IA</h2>
          <p className="ai-plan-builder-subtitle">
            Descreva a contratação em linguagem natural para gerar uma prévia estruturada de postos, jornadas, benefícios e insumos.
          </p>
        </div>
        <span className="ai-plan-builder-badge">Estimativa orientativa</span>
      </div>

      <div className="ai-plan-builder-form">
        <div className="ai-plan-builder-field">
          <label className="ai-plan-builder-label" htmlFor={`${baseId}-description`}>
            Descreva a contratação desejada
          </label>
          <textarea
            id={`${baseId}-description`}
            className="ai-plan-builder-textarea"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ex.: 10 serventes de limpeza 44h e 1 encarregado em Salvador-BA, com insalubridade em banheiros"
            maxLength={1200}
            aria-describedby={`${baseId}-description-hint`}
          />
          <p id={`${baseId}-description-hint`} className="ai-plan-builder-hint">
            Informe cargos, quantidades, escala e localidade (5 a 1.200 caracteres). Não envie dados pessoais ou sigilosos.
          </p>
        </div>

        <div className="ai-plan-builder-examples">
          <span className="ai-plan-builder-examples-label">Exemplos rápidos para testar:</span>
          <div className="ai-plan-builder-chips">
            {EXAMPLE_PROMPTS.map((example) => (
              <button
                key={example}
                type="button"
                className="ai-plan-builder-chip"
                onClick={() => setDescription(example)}
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        <div className="ai-plan-builder-meta-grid">
          <div className="ai-plan-builder-field">
            <label className="ai-plan-builder-label" htmlFor={`${baseId}-municipality`}>
              UF / Município (opcional)
            </label>
            <input
              id={`${baseId}-municipality`}
              className="ai-plan-builder-input"
              type="text"
              value={localMunicipality}
              onChange={(event) => setLocalMunicipality(event.target.value)}
              placeholder="Ex.: Salvador-BA"
              maxLength={80}
            />
          </div>

          <div className="ai-plan-builder-field">
            <label className="ai-plan-builder-label" htmlFor={`${baseId}-ref-date`}>
              Data de referência (opcional)
            </label>
            <input
              id={`${baseId}-ref-date`}
              className="ai-plan-builder-input"
              type="date"
              value={localReferenceDate}
              onChange={(event) => setLocalReferenceDate(event.target.value)}
            />
          </div>
        </div>

        <div className="ai-plan-builder-actions">
          <button
            type="button"
            className="ai-plan-builder-btn-primary"
            disabled={!canGenerate}
            onClick={() => void handleGenerate()}
          >
            {busy ? "Gerando proposta…" : "Gerar proposta"}
          </button>
          <span className="ai-plan-builder-hint">
            Uso demonstrativo com limite diário de 30 consultas por rede.
          </span>
        </div>
      </div>

      {busy && (
        <div className="ai-plan-builder-status ai-plan-builder-status-loading" role="status" aria-live="polite">
          <strong>Estruturando proposta de PCFP…</strong>
          <span>Organizando postos, escalas, fatores de cobertura, benefícios e insumos estimados.</span>
        </div>
      )}

      {error && (
        <div className="ai-plan-builder-status ai-plan-builder-status-error" role="alert">
          <strong>Não foi possível gerar a proposta</strong>
          <span>{error} Próximo passo: revise a descrição informando cargos e quantidades ou tente novamente em instantes.</span>
        </div>
      )}

      {!busy && !error && !draft && (
        <div className="ai-plan-builder-empty">
          Preencha a descrição ou escolha um exemplo acima e clique em <strong>Gerar proposta</strong> para visualizar a tabela de postos antes de aplicar à planilha.
        </div>
      )}

      {draft && (
        <div className="ai-plan-builder-preview">
          <div className="ai-plan-builder-status ai-plan-builder-status-warning" role="status">
            <strong>Valores estimados por IA — confira CCT, pisos e pesquisa de preços antes de usar</strong>
            <span>
              Proposta gerada por {providerName}. Ao aplicar, os insumos são marcados com origem pendente para conferência.
            </span>
          </div>

          <div className="ai-plan-builder-preview-top">
            <h3 className="ai-plan-builder-preview-title">
              Prévia da estrutura ({draft.posts.length} {draft.posts.length === 1 ? "posto sugerido" : "postos sugeridos"})
            </h3>
            <span className="ai-plan-builder-selection-count">
              {selectedIndices.length} de {draft.posts.length} selecionado(s)
            </span>
          </div>

          <div className="ai-plan-builder-table-wrap">
            <table className="ai-plan-builder-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAllSelection}
                      aria-label="Selecionar todos os postos sugeridos"
                    />
                  </th>
                  <th>Função</th>
                  <th>Escala</th>
                  <th className="ai-plan-builder-num">Qtd</th>
                  <th className="ai-plan-builder-num">Cobertura</th>
                  <th className="ai-plan-builder-num">Salário</th>
                  <th>Adicionais</th>
                  <th className="ai-plan-builder-num">VA</th>
                  <th className="ai-plan-builder-num">VT</th>
                  <th>Insumos</th>
                </tr>
              </thead>
              <tbody>
                {draft.posts.map((post, index) => {
                  const checked = selectedIndices.includes(index);
                  const expanded = expandedIndices.includes(index);
                  const coverage = post.coverageFactor ?? SCHEDULE_DEFAULT_COVERAGE[post.schedule] ?? "1";
                  return (
                    <Fragment key={`${post.code}-${index}`}>
                      <tr className={checked ? "" : "ai-plan-builder-row-unchecked"}>
                        <td>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePostSelection(index)}
                            aria-label={`Aceitar posto ${post.role}`}
                          />
                        </td>
                        <td>
                          <span className="ai-plan-builder-role">{post.role}</span>
                          <span className="ai-plan-builder-code">{post.code}</span>
                        </td>
                        <td>{formatScheduleLabel(post.schedule)}</td>
                        <td className="ai-plan-builder-num">{post.quantity}</td>
                        <td className="ai-plan-builder-num">{coverage}</td>
                        <td className="ai-plan-builder-num">{formatCurrency(post.salaryBase)}</td>
                        <td>{formatAllowancesSummary(post)}</td>
                        <td className="ai-plan-builder-num">{formatCurrency(post.foodAllowance)}</td>
                        <td className="ai-plan-builder-num">
                          {formatCurrency(post.transportFare)} × {post.transportTripsPerDay}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="ai-plan-builder-toggle"
                            aria-expanded={expanded}
                            onClick={() => toggleInputsExpanded(index)}
                          >
                            {post.inputs.length} {post.inputs.length === 1 ? "item" : "itens"} {expanded ? "▴" : "▾"}
                          </button>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="ai-plan-builder-subrow">
                          <td colSpan={10}>
                            <div className="ai-plan-builder-subtable-box">
                              <p className="ai-plan-builder-subtable-title">
                                Insumos estimados para {post.role}
                              </p>
                              {post.inputs.length === 0 ? (
                                <p className="ai-plan-builder-hint">Nenhum insumo sugerido para este posto.</p>
                              ) : (
                                <table className="ai-plan-builder-subtable">
                                  <thead>
                                    <tr>
                                      <th>Categoria</th>
                                      <th>Descrição</th>
                                      <th>Unidade</th>
                                      <th className="ai-plan-builder-num">Qtd</th>
                                      <th className="ai-plan-builder-num">Preço est.</th>
                                      <th className="ai-plan-builder-num">Vida útil</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {post.inputs.map((item, itemIdx) => (
                                      <tr key={`${post.code}-${index}-item-${itemIdx}`}>
                                        <td>{formatInputCategoryLabel(item.category)}</td>
                                        <td>
                                          {item.label}
                                          {item.technicalSpecification && (
                                            <span className="ai-plan-builder-hint" style={{ display: "block" }}>
                                              {item.technicalSpecification}
                                            </span>
                                          )}
                                        </td>
                                        <td>{item.unit}</td>
                                        <td className="ai-plan-builder-num">{item.quantity}</td>
                                        <td className="ai-plan-builder-num">{formatCurrency(item.unitValue)}</td>
                                        <td className="ai-plan-builder-num">{item.usefulLifeMonths} meses</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {draft.notes.length > 0 && (
            <div>
              <p className="ai-plan-builder-label" style={{ margin: "0 0 6px" }}>
                Premissas e observações da proposta
              </p>
              <ul className="ai-plan-builder-notes">
                {draft.notes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {applyFeedback && (
            <div className="ai-plan-builder-status ai-plan-builder-status-success" role="status">
              <strong>Proposta aplicada</strong>
              <span>{applyFeedback}</span>
            </div>
          )}

          <div className="ai-plan-builder-apply-bar">
            <span className="ai-plan-builder-hint">
              {currentPostCount > 0
                ? `A planilha atual possui ${currentPostCount} ${currentPostCount === 1 ? "posto" : "postos"}.`
                : "A planilha atual está vazia."}
            </span>
            <div className="ai-plan-builder-actions">
              <button
                type="button"
                className="ai-plan-builder-btn-secondary"
                disabled={selectedIndices.length === 0}
                onClick={() => handleApply("append")}
              >
                Acrescentar aos postos
              </button>
              <button
                type="button"
                className="ai-plan-builder-btn-primary"
                disabled={selectedIndices.length === 0}
                onClick={() => handleApply("replace")}
              >
                Substituir postos atuais
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
