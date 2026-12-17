"use client";

import { useMemo } from "react";
import { calculate, calculateServicePlan } from "../../dist/src/engine/index.js";
import { createDemoInput } from "./demo-input";
import { buildServiceTemplate, buildTemplateInput, type PcfpTemplate } from "./template-catalog";
import "./dashboard-panel.css";

export interface DashboardDraftSummary {
  title: string;
  postCount: number;
  monthlyTotal: string;
}

export type DashboardNavigationArea =
  | "repactuation"
  | "readjustment"
  | "rebalance"
  | "service-plan"
  | "dispensa"
  | "srp"
  | "pcfp";

export interface DashboardPanelProps {
  templates: PcfpTemplate[];
  draftSummary?: DashboardDraftSummary;
  onOpenTemplate: (templateId: string) => void;
  onStartBlank: () => void;
  onStartWithAi: () => void;
  onNavigate: (area: DashboardNavigationArea) => void;
  formatCurrency: (v: string) => string;
}

interface TemplateEstimate {
  monthlyTotal: string | null;
  scopeLabel: string;
  error: boolean;
}

function computeTemplateEstimate(template: PcfpTemplate): TemplateEstimate {
  if (template.status !== "DISPONIVEL") {
    return { monthlyTotal: null, scopeLabel: "Em desenvolvimento", error: false };
  }

  if (template.regime === "SEM_DEMO") {
    const itemCount = template.serviceItems?.length ?? 0;
    const scopeLabel = `${itemCount} ${itemCount === 1 ? "item de serviço" : "itens de serviço"}`;
    try {
      const base = createDemoInput();
      const items = buildServiceTemplate(template.id);
      const result = calculateServicePlan({
        calculationId: `preview-${template.id}`,
        referenceDate: base.referenceDate,
        taxProfile: base.taxProfile,
        contract: base.contract,
        parameters: base.parameters,
        items,
      });
      if (result.status === "INVALID") {
        return { monthlyTotal: null, scopeLabel, error: true };
      }
      return { monthlyTotal: result.totalMonthly, scopeLabel, error: false };
    } catch {
      return { monthlyTotal: null, scopeLabel, error: true };
    }
  }

  const totalPosts = template.roles.reduce((sum, role) => {
    const parsed = Number(role.quantity);
    return sum + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
  }, 0);
  const scopeLabel = `${totalPosts} ${totalPosts === 1 ? "posto" : "postos"}`;

  try {
    const input = buildTemplateInput(template.id);
    const result = calculate(input);
    const total = result.contracts[0]?.totalMonthly;
    if (result.status === "INVALID" || !total) {
      return { monthlyTotal: null, scopeLabel, error: true };
    }
    return { monthlyTotal: total, scopeLabel, error: false };
  } catch {
    return { monthlyTotal: null, scopeLabel, error: true };
  }
}

const SHORTCUTS: Array<{
  area: DashboardNavigationArea;
  title: string;
  description: string;
}> = [
  {
    area: "repactuation",
    title: "Repactuação",
    description: "Atualize pisos salariais, benefícios e insumos conforme nova CCT.",
  },
  {
    area: "readjustment",
    title: "Reajuste",
    description: "Aplique índice oficial (IPCA, INPC ou setorial) após 12 meses.",
  },
  {
    area: "rebalance",
    title: "Reequilíbrio",
    description: "Simule revisão extraordinária por variação documentada de custos.",
  },
  {
    area: "service-plan",
    title: "Planilha Sem DEMO",
    description: "Serviços sob demanda por hora técnica, m², chamado ou unidade.",
  },
  {
    area: "dispensa",
    title: "Dispensa de licitação",
    description: "Estruture contratação direta com conferência de parâmetros.",
  },
  {
    area: "srp",
    title: "SRP (Registro de Preços)",
    description: "Planeje estimativas e quantitativos para ata de registro de preços.",
  },
];

export function DashboardPanel({
  templates,
  draftSummary,
  onOpenTemplate,
  onStartBlank,
  onStartWithAi,
  onNavigate,
  formatCurrency,
}: DashboardPanelProps) {
  const estimates = useMemo(() => {
    const map = new Map<string, TemplateEstimate>();
    for (const template of templates) {
      map.set(template.id, computeTemplateEstimate(template));
    }
    return map;
  }, [templates]);

  return (
    <main className="app-shell dashboard-page">
      <section className="intro">
        <p className="eyebrow">VISÃO GERAL · PLANILHAGOV</p>
        <h1>Monte a planilha de custos em minutos</h1>
        <p>
          Comece descrevendo a contratação com IA, abra um modelo pronto já calculável ou monte sua planilha do zero.
        </p>
      </section>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">
          i
        </span>
        <p>
          <strong>Ambiente demonstrativo.</strong> Os modelos apresentam valores de referência estimados para 2026 e não
          homologados. Substitua salários pelo piso da CCT aplicável e confirme preços em pesquisa de mercado. Os dados
          ficam apenas nesta sessão.
        </p>
      </div>

      {draftSummary ? (
        <section className="dash-draft-card" aria-labelledby="dash-draft-title">
          <div className="dash-draft-copy">
            <span className="dash-draft-label">Rascunho atual</span>
            <h2 id="dash-draft-title">{draftSummary.title}</h2>
            <p className="dash-draft-meta">
              {draftSummary.postCount} {draftSummary.postCount === 1 ? "posto" : "postos"} · Valor mensal estimado:{" "}
              <span className="dash-money">{formatCurrency(draftSummary.monthlyTotal)}</span>
            </p>
          </div>
          <button type="button" className="button button-primary" onClick={() => onNavigate("pcfp")}>
            Continuar editando
          </button>
        </section>
      ) : null}

      <div className="dash-sections">
        <section className="dash-section" aria-labelledby="dash-paths-title">
          <div className="dash-section-header">
            <h2 id="dash-paths-title">Caminhos para começar</h2>
            <p>Escolha a forma mais rápida para o estágio atual do seu processo.</p>
          </div>
          <div className="dash-paths-grid">
            <article className="dash-path-card dash-path-card-featured">
              <div>
                <h3>Começar com IA</h3>
                <p>Descreva a contratação em texto livre para gerar postos, escalas e insumos iniciais editáveis.</p>
              </div>
              <button type="button" className="button button-primary" onClick={onStartWithAi}>
                Começar com IA
              </button>
            </article>

            <article className="dash-path-card">
              <div>
                <h3>Usar um modelo pronto</h3>
                <p>Selecione um serviço típico com salários, benefícios e kits estimados prontos para cálculo.</p>
              </div>
              <a href="#modelos-prontos" className="button button-secondary">
                Explorar modelos
              </a>
            </article>

            <article className="dash-path-card">
              <div>
                <h3>Planilha em branco</h3>
                <p>Crie a composição do zero definindo regime, perfil tributário, postos e parâmetros.</p>
              </div>
              <button type="button" className="button button-secondary" onClick={onStartBlank}>
                Planilha em branco
              </button>
            </article>
          </div>
        </section>

        <section id="modelos-prontos" className="dash-section" aria-labelledby="dash-templates-title">
          <div className="dash-section-header">
            <h2 id="dash-templates-title">Modelos prontos para calcular</h2>
            <p>Estimativas mensais calculadas ao vivo com os parâmetros padrão da sessão.</p>
          </div>

          {templates.length === 0 ? (
            <div className="dash-empty">
              <p>Nenhum modelo disponível no catálogo no momento.</p>
              <button type="button" className="button button-secondary" onClick={onStartBlank}>
                Iniciar planilha em branco
              </button>
            </div>
          ) : (
            <div className="dash-templates-grid">
              {templates.map((template) => {
                const estimate = estimates.get(template.id);
                const isAvailable = template.status === "DISPONIVEL";
                const regimeLabel = template.regime === "SEM_DEMO" ? "Sem DEMO" : "Com DEMO";
                return (
                  <article className="dash-template-card" key={template.id}>
                    <div className="dash-template-top">
                      <div className="dash-template-badges">
                        <span className={`dash-badge ${template.regime === "SEM_DEMO" ? "dash-badge-neutral" : "dash-badge-info"}`}>
                          {regimeLabel}
                        </span>
                        {!isAvailable ? <span className="dash-badge dash-badge-warn">Em desenvolvimento</span> : null}
                      </div>
                      <h3>{template.title}</h3>
                      <p className="dash-template-desc">{template.description}</p>
                    </div>

                    <div className="dash-template-metrics">
                      <div>
                        <span className="dash-metric-label">Estimativa mensal</span>
                        <span className="dash-metric-value">
                          {estimate?.monthlyTotal
                            ? formatCurrency(estimate.monthlyTotal)
                            : estimate?.error
                              ? "Indisponível no momento"
                              : "Em breve"}
                        </span>
                      </div>
                      <span className="dash-metric-posts">{estimate?.scopeLabel ?? ""}</span>
                    </div>

                    <p className="dash-reference-note">{template.referenceNote}</p>

                    <button
                      type="button"
                      className="button button-primary"
                      disabled={!isAvailable}
                      onClick={() => onOpenTemplate(template.id)}
                    >
                      {isAvailable ? "Abrir modelo" : "Em desenvolvimento"}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="dash-section" aria-labelledby="dash-shortcuts-title">
          <div className="dash-section-header">
            <h2 id="dash-shortcuts-title">Atalhos para recomposição e regimes</h2>
            <p>Acesse diretamente as calculadoras de alteração contratual e modalidades específicas.</p>
          </div>
          <div className="dash-shortcuts-grid">
            {SHORTCUTS.map((shortcut) => (
              <button
                key={shortcut.area}
                type="button"
                className="dash-shortcut-btn"
                onClick={() => onNavigate(shortcut.area)}
              >
                <strong>{shortcut.title}</strong>
                <span>{shortcut.description}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
