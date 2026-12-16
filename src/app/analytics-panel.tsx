"use client";

import { Fragment, useId, useState } from "react";
import type { CalculationInput, CalculationResult, ModuleResult, RubricResult } from "@/engine/types";
import { formatCurrency } from "./currency-input";

const moduleLabels: Record<string, string> = {
  M1: "Módulo 1 · Remuneração",
  "M2.1": "Submódulo 2.1 · 13º e férias",
  "M2.2": "Submódulo 2.2 · Encargos sociais",
  "M2.3": "Submódulo 2.3 · Benefícios",
  M3: "Módulo 3 · Rescisão",
  M4: "Módulo 4 · Reposição",
  M5: "Módulo 5 · Insumos",
  M6: "Módulo 6 · Custos indiretos, lucro e tributos",
};

function moduleTitle(module: ModuleResult): string {
  return moduleLabels[module.code] ?? module.label;
}

function formatRate(rate: string | undefined): string {
  if (rate === undefined || rate === "") return "—";
  const value = Number(rate);
  if (!Number.isFinite(value)) return "—";
  return `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
}

function safeCurrency(value: string): string {
  try {
    return formatCurrency(value);
  } catch {
    return value;
  }
}

function MemoryDetails({ rubric }: { rubric: RubricResult }) {
  return (
    <details className="analytics-memory">
      <summary>Memória de cálculo · {rubric.code} · {rubric.label}</summary>
      <dl className="analytics-memory-grid">
        <div><dt>Código</dt><dd>{rubric.code}</dd></div>
        <div><dt>Rótulo</dt><dd>{rubric.label}</dd></div>
        <div><dt>Base de cálculo</dt><dd>{safeCurrency(rubric.base)}</dd></div>
        <div><dt>Taxa</dt><dd>{formatRate(rubric.rate)}</dd></div>
        <div><dt>Valor</dt><dd>{safeCurrency(rubric.value)}</dd></div>
        {rubric.formula && <div className="analytics-memory-wide"><dt>Memória / fórmula</dt><dd>{rubric.formula}</dd></div>}
        {rubric.legalReferences.length > 0 && (
          <div className="analytics-memory-wide"><dt>Referências legais</dt><dd>{rubric.legalReferences.join("; ")}</dd></div>
        )}
        {rubric.parameterIds.length > 0 && (
          <div className="analytics-memory-wide"><dt>Parâmetros</dt><dd>{rubric.parameterIds.join(", ")}</dd></div>
        )}
      </dl>
    </details>
  );
}

function ModuleTable({ module, idPrefix }: { module: ModuleResult; idPrefix: string }) {
  const headingId = `${idPrefix}-${module.code.replace(/[^a-zA-Z0-9]+/g, "-")}`;
  const title = moduleTitle(module);
  return (
    <section className="analytics-module" aria-labelledby={headingId}>
      <div className="analytics-module-heading">
        <h3 id={headingId}><span className="module-code">{module.code}</span>{title}</h3>
        <strong>{safeCurrency(module.total)}</strong>
      </div>
      {module.rubrics.length === 0 ? (
        <p className="empty-state">Nenhuma rubrica composta para este módulo no cenário atual.</p>
      ) : (
        <div className="table-scroll">
          <table className="analytics-table">
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Descrição</th>
                <th scope="col">Base de cálculo</th>
                <th scope="col">Taxa</th>
                <th scope="col">Valor</th>
              </tr>
            </thead>
            <tbody>
              {module.rubrics.map((rubric) => (
                <Fragment key={rubric.code}>
                  <tr>
                    <th scope="row" className="analytics-code">{rubric.code}</th>
                    <td className="analytics-text">{rubric.label}</td>
                    <td className="analytics-numeric">{safeCurrency(rubric.base)}</td>
                    <td className="analytics-numeric">{formatRate(rubric.rate)}</td>
                    <td className="analytics-numeric">{safeCurrency(rubric.value)}</td>
                  </tr>
                  <tr className="analytics-memory-row">
                    <td colSpan={5}><MemoryDetails rubric={rubric} /></td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={4}>Total do módulo {module.code}</th>
                <td className="analytics-numeric">{safeCurrency(module.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

export function AnalyticsPanel({ input, result }: { input: CalculationInput; result: CalculationResult }) {
  const selectId = useId();
  const hintId = `${selectId}-hint`;
  const [selectedPostId, setSelectedPostId] = useState("all");
  const contract = result.contracts[0];
  const posts = contract?.posts ?? [];
  const selectedPost = selectedPostId === "all" ? undefined : posts.find((post) => post.postId === selectedPostId);
  const selectValue = selectedPost ? selectedPost.postId : "all";
  const invalid = result.status === "INVALID";

  return (
    <main className="app-shell analytics-page">
      <section className="intro">
        <p className="eyebrow">VISÃO ANALÍTICA · PASSO 4</p>
        <h1>Visão analítica da planilha</h1>
        <p>Grade completa dos Módulos 1 a 6 do cenário atual, com filtro por posto e memória de cálculo por rubrica. Os valores são demonstrativos e não homologados.</p>
      </section>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">i</span>
        <p>
          <strong>Dados desta sessão.</strong> Esta visão apenas lê o resultado calculado; altere os dados na planilha
          para atualizar os valores. A memória de cálculo não substitui análise técnica ou jurídica.
        </p>
      </div>

      <section className="panel analytics-panel" aria-labelledby="analytics-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">MEMÓRIA DE CÁLCULO</p>
            <h2 id="analytics-heading">Grade analítica dos módulos</h2>
          </div>
          <span className="draft-tag">DEMO · não homologado</span>
        </div>

        {invalid ? (
          <div className="analytics-invalid" role="alert">
            <strong>Não foi possível gerar a visão analítica: o cálculo está inválido.</strong>
            <p>Corrija os dados indicados na planilha para visualizar as rubricas e a memória de cálculo.</p>
            {result.validationErrors.length > 0 && (
              <ul>
                {result.validationErrors.map((error, index) => (
                  <li key={`${error.code}-${error.path ?? ""}-${index}`}>{error.message}</li>
                ))}
              </ul>
            )}
          </div>
        ) : !contract || posts.length === 0 ? (
          <p className="empty-state">Preencha os dados do contrato e dos postos para visualizar a grade analítica.</p>
        ) : (
          <>
            <div className="analytics-controls">
              <div className="field analytics-post-field">
                <label htmlFor={selectId}>Posto</label>
                <select id={selectId} value={selectValue} aria-describedby={hintId} onChange={(event) => setSelectedPostId(event.target.value)}>
                  <option value="all">Todos os postos</option>
                  {posts.map((post) => (
                    <option key={post.postId} value={post.postId}>{post.code} · {post.role || "Posto"}</option>
                  ))}
                </select>
                <small id={hintId} className="field-hint">Selecione um posto para ver a grade por rubrica ou mantenha todos para a grade consolidada do contrato.</small>
              </div>
            </div>

            <div className="tool-result-grid" aria-live="polite">
              {selectedPost ? (
                <>
                  <div><span>Total geral do posto · {selectedPost.code}</span><strong>{safeCurrency(selectedPost.costPerPost)}</strong></div>
                  <div><span>Custo mensal no contrato</span><strong>{safeCurrency(selectedPost.contractCost)}</strong></div>
                  <div><span>Total mensal do contrato</span><strong>{safeCurrency(contract.totalMonthly)}</strong></div>
                  <div><span>Quantidade · fator de cobertura</span><strong>{selectedPost.quantity} × {selectedPost.coverageFactor}</strong></div>
                </>
              ) : (
                <>
                  <div><span>Total geral do contrato</span><strong>{safeCurrency(contract.totalMonthly)}</strong></div>
                  <div><span>Postos calculados</span><strong>{posts.length}</strong></div>
                  <div><span>Duração do contrato</span><strong>{input.contract.durationMonths} meses</strong></div>
                </>
              )}
            </div>

            {selectedPost ? (
              <p className="field-note">
                Posto {selectedPost.code} · {selectedPost.role || "Sem função"} · {safeCurrency(selectedPost.costPerPost)} por posto.
                Valores calculados pelo motor {result.engineVersion}.
              </p>
            ) : (
              <section className="analytics-section" aria-labelledby="analytics-posts-heading">
                <h3 id="analytics-posts-heading" className="analytics-subheading">Resumo por posto</h3>
                <div className="table-scroll">
                  <table className="analytics-table">
                    <thead>
                      <tr>
                        <th scope="col">Posto</th>
                        <th scope="col">Função</th>
                        <th scope="col">Quantidade</th>
                        <th scope="col">Fator de cobertura</th>
                        <th scope="col">Custo por posto</th>
                        <th scope="col">Custo mensal no contrato</th>
                      </tr>
                    </thead>
                    <tbody>
                      {posts.map((post) => (
                        <tr key={post.postId}>
                          <th scope="row" className="analytics-code">{post.code}</th>
                          <td className="analytics-text">{post.role || "—"}</td>
                          <td className="analytics-numeric">{post.quantity}</td>
                          <td className="analytics-numeric">{post.coverageFactor}</td>
                          <td className="analytics-numeric">{safeCurrency(post.costPerPost)}</td>
                          <td className="analytics-numeric">{safeCurrency(post.contractCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row" colSpan={5}>Total geral do contrato</th>
                        <td className="analytics-numeric">{safeCurrency(contract.totalMonthly)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            )}

            <section className="analytics-section" aria-labelledby="analytics-grade-heading">
              <h3 id="analytics-grade-heading" className="analytics-subheading">
                {selectedPost ? `Grade do posto ${selectedPost.code} · Módulos 1 a 6` : "Grade consolidada do contrato · Módulos 1 a 6"}
              </h3>
              <p className="field-note">
                Cada rubrica apresenta código, descrição, base de cálculo, taxa e valor. Abra “Memória de cálculo” para consultar a fórmula,
                as referências legais e os parâmetros usados. O Módulo 6 já inclui os módulos 1 a 5 no preço final.
              </p>
              <div className="analytics-modules">
                {(selectedPost ? selectedPost.modules : contract.modules).map((module) => (
                  <ModuleTable key={module.code} module={module} idPrefix={selectedPost ? `analytics-${selectedPost.postId}` : "analytics-contrato"} />
                ))}
              </div>
            </section>

            {selectedPost && selectedPost.contractModules && selectedPost.contractModules.length > 0 && (
              <details className="parameter-editor analytics-contract-modules">
                <summary>Módulos contratuais · insumos globais e preço final do contrato</summary>
                <p className="field-note">
                  Inclui os insumos globais do contrato (Módulo 5) e o preço final consolidado (Módulo 6), que diferem do custo por posto
                  quando há quantidade maior que um ou insumos compartilhados.
                </p>
                <div className="analytics-modules">
                  {selectedPost.contractModules.map((module) => (
                    <ModuleTable key={module.code} module={module} idPrefix={`analytics-contrato-${selectedPost.postId}`} />
                  ))}
                </div>
              </details>
            )}

            <p className="field-note">
              O cálculo é orientativo: parâmetros demonstrativos, não homologados, exigem revisão técnica. Total mensal do contrato: {safeCurrency(contract.totalMonthly)}.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
