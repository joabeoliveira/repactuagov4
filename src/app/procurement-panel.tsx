"use client";

import type { CalculationInput, CalculationResult } from "@/engine/types";
import { CurrencyInput } from "./currency-input";
import {
  DEFAULT_DISPENSA_LIMIT_NOTE,
  DEFAULT_SRP_ATA_MONTHS,
  evaluateDispensa,
  evaluateSrp,
  formatProcurementSummaryText,
  type DispensaHypothesis,
  type ProcurementMode,
  type ProcurementSettings,
} from "./procurement-mode";
import "./procurement-panel.css";

function StatusIcon({ kind }: { kind: "ok" | "warning" | "info" }) {
  if (kind === "ok") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 12.5 2.5 2.5 4.5-5" />
      </svg>
    );
  }
  if (kind === "warning") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m12 3.5 9 16H3l9-16Z" />
        <path d="M12 10v4M12 17h.01" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  );
}

export type ProcurementPanelProps = {
  settings: ProcurementSettings;
  onChange: (next: ProcurementSettings) => void;
  input: CalculationInput;
  result: CalculationResult;
  formatCurrency: (value: string) => string;
};

const MODE_OPTIONS: Array<{ value: ProcurementMode; title: string; subtitle: string }> = [
  {
    value: "LICITACAO",
    title: "Licitação",
    subtitle: "Contratação ordinária com quantitativo definido na planilha.",
  },
  {
    value: "DISPENSA",
    title: "Dispensa de licitação",
    subtitle: "Enquadramento no art. 75 da Lei 14.133/2021 com conferência orientativa.",
  },
  {
    value: "SRP",
    title: "SRP · Registro de preços",
    subtitle: "Estimativa por preço unitário mensal e quantidades mínima/máxima da ata.",
  },
];

export function ProcurementPanel({
  settings,
  onChange,
  input,
  result,
  formatCurrency,
}: ProcurementPanelProps) {
  const dispensaEval = settings.mode === "DISPENSA" ? evaluateDispensa(settings.dispensa, input, result) : null;
  const srpEval = settings.mode === "SRP" ? evaluateSrp(settings.srp, input, result) : null;

  function setMode(mode: ProcurementMode) {
    onChange({ ...settings, mode });
  }

  function updateDispensa(patch: Partial<ProcurementSettings["dispensa"]>) {
    onChange({
      ...settings,
      dispensa: { ...settings.dispensa, ...patch },
    });
  }

  function updateSrpPostQty(kind: "min" | "max", postId: string, value: string) {
    if (kind === "max") {
      onChange({
        ...settings,
        srp: {
          ...settings.srp,
          maxQuantityByPost: { ...settings.srp.maxQuantityByPost, [postId]: value },
        },
      });
      return;
    }
    onChange({
      ...settings,
      srp: {
        ...settings.srp,
        minQuantityByPost: { ...(settings.srp.minQuantityByPost ?? {}), [postId]: value },
      },
    });
  }

  function updateAtaMonths(raw: string) {
    const parsed = Number.parseInt(raw, 10);
    const ataMonths = Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, 120) : DEFAULT_SRP_ATA_MONTHS;
    onChange({
      ...settings,
      srp: { ...settings.srp, ataMonths },
    });
  }

  return (
    <fieldset className="procurement-fieldset">
      <legend>Modalidade da contratação</legend>
      <div className="procurement-mode-grid" role="radiogroup" aria-label="Modalidade da contratação">
        {MODE_OPTIONS.map((option) => {
          const selected = settings.mode === option.value;
          return (
            <label key={option.value} className={`procurement-mode-card${selected ? " is-selected" : ""}`}>
              <input
                type="radio"
                name="procurement-mode"
                value={option.value}
                checked={selected}
                onChange={() => setMode(option.value)}
              />
              <span>
                <strong>{option.title}</strong>
                <small>{option.subtitle}</small>
              </span>
            </label>
          );
        })}
      </div>

      {settings.mode === "LICITACAO" && (
        <div className="procurement-banner procurement-banner-info">
          <StatusIcon kind="info" />
          <span>
            <strong>Licitação ordinária:</strong> os quantitativos e prazos informados na planilha representam a estimativa direta da contratação.
          </span>
        </div>
      )}

      {settings.mode === "DISPENSA" && dispensaEval && (
        <div className="procurement-body">
          <div className="procurement-fields-row">
            <div className="procurement-field">
              <label htmlFor="dispensa-hypothesis">Hipótese da dispensa</label>
              <select
                id="dispensa-hypothesis"
                value={settings.dispensa.hypothesis}
                onChange={(event) => updateDispensa({ hypothesis: event.target.value as DispensaHypothesis })}
              >
                <option value="VALOR_SERVICOS">Por valor (art. 75, II, Lei 14.133/2021)</option>
                <option value="EMERGENCIAL">Emergencial (art. 75, VIII, Lei 14.133/2021)</option>
                <option value="OUTRA">Outra hipótese legal</option>
              </select>
            </div>

            {settings.dispensa.hypothesis === "VALOR_SERVICOS" && (
              <div className="procurement-field">
                <label htmlFor="dispensa-value-limit">Limite legal de referência (R$)</label>
                <CurrencyInput
                  id="dispensa-value-limit"
                  value={settings.dispensa.valueLimit || "0"}
                  onChange={(valueLimit) => updateDispensa({ valueLimit })}
                />
                <p className="procurement-hint">
                  Pré-preenchido com R$ 62.725,59 ({DEFAULT_DISPENSA_LIMIT_NOTE}).
                </p>
              </div>
            )}
          </div>

          {settings.dispensa.hypothesis === "VALOR_SERVICOS" && (
            result.status === "INVALID" ? (
              <div className="procurement-banner procurement-banner-info">
                <StatusIcon kind="info" />
                <span>Conclua o preenchimento dos postos para comparar o valor global estimado com o limite da dispensa.</span>
              </div>
            ) : (
              <div className="procurement-metrics">
                <div className="procurement-metric">
                  <span>Estimado na contratação ({dispensaEval.durationMonths} meses)</span>
                  <strong>{formatCurrency(dispensaEval.estimatedContractTotal)}</strong>
                </div>
                <div className="procurement-metric">
                  <span>Limite editável informado</span>
                  <strong>{dispensaEval.limitValue ? formatCurrency(dispensaEval.limitValue) : "—"}</strong>
                </div>
                <div className="procurement-metric">
                  <span>Situação orientativa</span>
                  <span
                    className={`procurement-status-pill ${
                      dispensaEval.limitStatus === "WITHIN_LIMIT"
                        ? "procurement-status-ok"
                        : "procurement-status-warning"
                    }`}
                  >
                    <StatusIcon kind={dispensaEval.limitStatus === "WITHIN_LIMIT" ? "ok" : "warning"} />
                    {dispensaEval.limitStatus === "WITHIN_LIMIT"
                      ? "Dentro do limite"
                      : dispensaEval.limitStatus === "ABOVE_LIMIT"
                        ? "Acima do limite"
                        : "Informe um limite válido"}
                  </span>
                </div>
              </div>
            )
          )}

          {settings.dispensa.hypothesis === "EMERGENCIAL" && (
            <div
              className={`procurement-banner ${
                dispensaEval.emergencialExceeds12Months ? "procurement-banner-warning" : "procurement-banner-ok"
              }`}
            >
              <StatusIcon kind={dispensaEval.emergencialExceeds12Months ? "warning" : "ok"} />
              <span>
                {dispensaEval.emergencialExceeds12Months
                  ? `Atenção: a vigência informada (${dispensaEval.durationMonths} meses) ultrapassa o prazo máximo de 1 ano (12 meses) previsto no art. 75, VIII, da Lei 14.133/2021, vedada a prorrogação.`
                  : `Vigência de ${dispensaEval.durationMonths} meses compatível com o prazo máximo de 1 ano (art. 75, VIII, Lei 14.133/2021, vedada prorrogação).`}
              </span>
            </div>
          )}

          {settings.dispensa.hypothesis === "OUTRA" && (
            <div className="procurement-field">
              <label htmlFor="dispensa-legal-note">Fundamento legal e observação</label>
              <textarea
                id="dispensa-legal-note"
                value={settings.dispensa.legalBasisNote}
                placeholder="Ex.: art. 75, III, alínea 'a', da Lei 14.133/2021 — licitação deserta."
                onChange={(event) => updateDispensa({ legalBasisNote: event.target.value })}
              />
            </div>
          )}

          <div className="procurement-banner procurement-banner-info">
            <StatusIcon kind="info" />
            <span>
              Lembrete: contratos com dedicação exclusiva de mão de obra por dispensa de licitação exigem justificativa específica nos autos.
            </span>
          </div>
        </div>
      )}

      {settings.mode === "SRP" && srpEval && (
        <div className="procurement-body">
          <div className="procurement-fields-row">
            <div className="procurement-field">
              <label htmlFor="srp-ata-months">Vigência estimada da ata (meses)</label>
              <input
                id="srp-ata-months"
                type="number"
                min="1"
                max="120"
                step="1"
                value={srpEval.ataMonths}
                onChange={(event) => updateAtaMonths(event.target.value)}
              />
              <p className="procurement-hint">Padrão de 12 meses para cálculo do valor estimado da ata.</p>
            </div>
          </div>

          {srpEval.posts.length === 0 ? (
            <div className="procurement-banner procurement-banner-info">
              <StatusIcon kind="info" />
              <span>Adicione ao menos um posto no Passo 2 para estimar quantidades mínima e máxima da ata.</span>
            </div>
          ) : (
            <div className="procurement-table-wrap">
              <table className="procurement-table">
                <thead>
                  <tr>
                    <th>Posto</th>
                    <th className="is-numeric">Preço unit./mês</th>
                    <th className="is-numeric">Qtd. planilha</th>
                    <th className="is-numeric">Qtd. mínima</th>
                    <th className="is-numeric">Qtd. máxima</th>
                    <th className="is-numeric">Máx. mensal</th>
                    <th className="is-numeric">Estimado ata ({srpEval.ataMonths}m)</th>
                  </tr>
                </thead>
                <tbody>
                  {srpEval.posts.map((post) => (
                    <tr key={post.postId}>
                      <td>
                        <strong>{post.code}</strong>
                        {post.role !== post.code && <div className="procurement-hint">{post.role}</div>}
                      </td>
                      <td className="is-numeric">
                        {result.status === "INVALID" ? "—" : formatCurrency(post.unitMonthlyPrice)}
                      </td>
                      <td className="is-numeric">{post.planQuantity}</td>
                      <td className="is-numeric">
                        <input
                          aria-label={`Quantidade mínima estimada para ${post.code}`}
                          className="procurement-qty-input"
                          type="number"
                          min="0"
                          step="1"
                          value={post.minQuantity}
                          onChange={(event) => updateSrpPostQty("min", post.postId, event.target.value)}
                        />
                      </td>
                      <td className="is-numeric">
                        <input
                          aria-label={`Quantidade máxima estimada para ${post.code}`}
                          className="procurement-qty-input"
                          type="number"
                          min="0"
                          step="1"
                          value={post.maxQuantity}
                          onChange={(event) => updateSrpPostQty("max", post.postId, event.target.value)}
                        />
                      </td>
                      <td className="is-numeric">
                        {result.status === "INVALID" ? "—" : formatCurrency(post.maxMonthlyValue)}
                      </td>
                      <td className="is-numeric">
                        {result.status === "INVALID" ? "—" : formatCurrency(post.maxAtaValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={5}>Total estimado da ata ({srpEval.ataMonths} meses)</td>
                    <td className="is-numeric">
                      {result.status === "INVALID" ? "—" : formatCurrency(srpEval.totalMonthlyMax)}
                    </td>
                    <td className="is-numeric">
                      {result.status === "INVALID" ? "—" : formatCurrency(srpEval.totalAtaValue)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {srpEval.posts.some((post) => post.minExceedsMax) && (
            <div className="procurement-banner procurement-banner-warning">
              <StatusIcon kind="warning" />
              <span>Há posto com quantidade mínima superior à máxima estimada; revise os valores da ata.</span>
            </div>
          )}

          <div className="procurement-banner procurement-banner-info">
            <StatusIcon kind="info" />
            <span>
              No SRP, a planilha estima o preço unitário mensal por posto e as quantidades registradas não constituem compromisso de contratação.
            </span>
          </div>
        </div>
      )}
    </fieldset>
  );
}

export function ProcurementSummary({
  settings,
  input,
  result,
  formatCurrency,
}: {
  settings: ProcurementSettings;
  input: CalculationInput;
  result: CalculationResult;
  formatCurrency: (value: string) => string;
}) {
  const summary = formatProcurementSummaryText(settings, input, result, formatCurrency);
  return (
    <div className={`procurement-summary-chip is-${summary.status}`}>
      <StatusIcon kind={summary.status} />
      <span>
        <strong>{summary.title}</strong> · {summary.detail}
      </span>
    </div>
  );
}
