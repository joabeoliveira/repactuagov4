"use client";

import type { CalculationInput, CalculationResult } from "@/engine/types";
import type { ShellArea } from "./access-shell";

type Props = {
  input: CalculationInput;
  result: CalculationResult;
  monthlyTotal: string;
  globalTotal: string;
  formatCurrency: (value: string) => string;
  onOpenPlan: () => void;
  onNavigate: (area: ShellArea) => void;
};

const availableAreas: Array<{ area: ShellArea; label: string }> = [
  { area: "sem-demo", label: "Serviços sem dedicação exclusiva" },
  { area: "repactuation", label: "Repactuação" },
  { area: "readjustment", label: "Reajuste" },
  { area: "tax-transition", label: "Revisão Tributária CBS/IBS" },
  { area: "renewal", label: "Renovação (Ano 2+)" },
  { area: "linked-account", label: "Conta-Depósito Vinculada" },
];

export function DashboardPanel({ input, result, monthlyTotal, globalTotal, formatCurrency, onOpenPlan, onNavigate }: Props) {
  const status = result.status === "INVALID"
    ? { label: "Revise os dados da planilha", className: "status-invalid" }
    : result.status === "VALID_WITH_WARNINGS"
      ? { label: "Estimativa com alertas", className: "status-warning" }
      : { label: "Estimativa calculada", className: "status-valid" };

  return (
    <main className="app-shell contract-tools-page" aria-labelledby="dashboard-heading">
      <section className="intro">
        <p className="eyebrow">VISÃO GERAL</p>
        <h1 id="dashboard-heading">Painel</h1>
        <p>Resumo do cenário aberto nesta sessão e atalhos para continuar o trabalho.</p>
      </section>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">i</span>
        <p><strong>Dados desta sessão.</strong> Este painel mostra apenas a planilha em edição. O rascunho não é salvo automaticamente e não há histórico de cenários nesta visão.</p>
      </div>

      <section className="panel contract-tool-panel" aria-labelledby="dashboard-summary-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">PLANILHA DE LICITAÇÃO</p>
            <h2 id="dashboard-summary-heading">Resumo do cenário atual</h2>
          </div>
          <span className={`calculation-status ${status.className}`} role="status">{status.label}</span>
        </div>

        <div className="tool-result-grid" aria-live="polite">
          <div><span>Valor mensal estimado</span><strong>{result.status === "INVALID" ? "—" : formatCurrency(monthlyTotal)}</strong></div>
          <div><span>Valor global estimado · {input.contract.durationMonths} meses</span><strong>{result.status === "INVALID" ? "—" : formatCurrency(globalTotal)}</strong></div>
          <div><span>Postos cadastrados</span><strong>{input.posts.length}</strong></div>
          <div><span>Alertas orientativos</span><strong>{result.warnings.length}</strong></div>
        </div>

        <p className="field-note">
          Referência: {input.referenceDate || "não informada"} · Município: {input.contract.municipalityId || "não informado"} · Valores demonstrativos, sujeitos à conferência.
        </p>
        {result.validationErrors.length > 0 && <p className="field-error" role="alert">Há {result.validationErrors.length} erro(s) de validação. Abra a planilha para revisar os campos destacados.</p>}

        <div className="panel-actions">
          <button className="button button-primary" type="button" onClick={onOpenPlan}>Abrir planilha de licitação</button>
        </div>
      </section>

      <section className="panel contract-tool-panel" aria-labelledby="dashboard-shortcuts-heading">
        <div className="panel-heading">
          <div><p className="eyebrow">FLUXOS DISPONÍVEIS</p><h2 id="dashboard-shortcuts-heading">Continuar em uma ferramenta</h2></div>
        </div>
        <div className="form-grid">
          {availableAreas.map(({ area, label }) => (
            <button className="button button-secondary" type="button" key={area} onClick={() => onNavigate(area)}>{label}</button>
          ))}
        </div>
        <p className="field-note">Reajuste em sentido estrito e Reequilíbrio/Revisão ainda não estão disponíveis; seus motores e fluxos próprios estão pendentes.</p>
      </section>
    </main>
  );
}
