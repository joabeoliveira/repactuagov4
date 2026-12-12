"use client";

import type { CalculationInput, CalculationResult, Warning } from "@/engine/types";

export type AuditNote = { warning: Warning; text: string; scenario: string };
export type AuditNotes = Record<string, AuditNote>;

type Props = {
  input: CalculationInput;
  result: CalculationResult;
  notes: AuditNotes;
  onNoteChange: (key: string, note: AuditNote | null) => void;
  onGoToStep: (step: 1 | 2 | 3) => void;
};

function warningKey(warning: Warning): string {
  return JSON.stringify([warning.code, warning.severity, warning.entityId ?? "", warning.message]);
}

function warningStep(warning: Warning): 1 | 2 | 3 | undefined {
  if (warning.code === "PARAMETER_NOT_HOMOLOGATED" || warning.code === "VT_DISCOUNT_MISSING") return 1;
  if (["INSALUBRITY_BASE_MISSING", "NIGHT_BASE_MISSING", "VT_NET_VALUE_CLAMPED_TO_ZERO"].includes(warning.code)) return 2;
  if (["INSUMO_WITHOUT_PRICE_SOURCE", "RESIDUAL_VALUE_EXCEEDS_UNIT_VALUE"].includes(warning.code)) return 3;
  return undefined;
}

export function AuditPanel({ input, result, notes, onNoteChange, onGoToStep }: Props) {
  const grouped = new Map<string, { warning: Warning; count: number }>();
  for (const warning of result.warnings) {
    const key = warningKey(warning);
    const previous = grouped.get(key);
    grouped.set(key, { warning, count: (previous?.count ?? 0) + 1 });
  }
  const scenario = JSON.stringify(input);
  const inactiveNotes = Object.entries(notes).filter(([key, note]) => note.text.trim() && !grouped.has(key));

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">PASSO 4 DE 4</p>
          <h2>Auditoria orientativa</h2>
        </div>
        <span className="draft-tag">DEMO · não homologado</span>
      </div>
      <p className="section-lead">
        Consulte os avisos emitidos pelo motor e registre justificativas opcionais. Esta revisão é parcial,
        não valida a conformidade legal e não substitui análise técnica ou jurídica.
      </p>
      <p className="audit-session-note">
        Justificativas ficam apenas nesta sessão. Se o cenário mudar, revise-as; alertas que não constarem
        do resultado ficam na seção de justificativas anteriores.
      </p>

      {result.status === "INVALID" && (
        <section className="audit-section">
          <h3>Dados que impedem o cálculo</h3>
          <p>Corrija os dados indicados nos passos anteriores. Os alertas abaixo podem estar incompletos enquanto não houver cálculo válido.</p>
          <ul className="audit-errors">
            {result.validationErrors.map((error, index) => <li key={`${error.code}-${error.path ?? ""}-${index}`}>{error.message}</li>)}
          </ul>
        </section>
      )}

      <section className="audit-section">
        <h3>Alertas do motor <span className="audit-count">{result.warnings.length}</span></h3>
        {result.warnings.length === 0 ? (
          <p>{result.status === "INVALID"
            ? "Nenhum alerta disponível para este cálculo inválido. As verificações podem não ter sido executadas."
            : "Nenhum alerta foi emitido nas verificações implementadas. Isso não significa aprovação ou conformidade do cenário."}</p>
        ) : (
          <div className="audit-list">
            {[...grouped.entries()].map(([key, { warning, count }], index) => {
              const note = notes[key];
              const stale = Boolean(note?.text.trim() && note.scenario !== scenario);
              const step = warningStep(warning);
              const post = input.posts.find((item) => item.id === warning.entityId);
              const id = `audit-note-${index}`;
              return (
                <details className="audit-item" key={key}>
                  <summary>
                    <span className={`audit-badge ${warning.severity === "INFO" ? "audit-info" : "audit-attention"}`}>
                      {warning.severity === "INFO" ? "Informação" : "Atenção"}
                    </span>
                    <span>{warning.message}{count > 1 ? ` (${count} ocorrências)` : ""}</span>
                    {note?.text.trim() && <span className="audit-note-state">{stale ? "Revisão pendente" : "Justificativa registrada"}</span>}
                    <span className="audit-expand" aria-hidden="true">＋</span>
                  </summary>
                  <div className="audit-item-body">
                    {post && <p>Posto: {post.code} · {post.role || "Sem função"}</p>}
                    {count > 1 && <p>Mensagens idênticas foram agrupadas; a justificativa se aplica ao grupo.</p>}
                    <label htmlFor={id}>Justificativa opcional</label>
                    <textarea
                      id={id}
                      rows={3}
                      value={note?.text ?? ""}
                      aria-label={`Justificativa opcional: ${warning.message}`}
                      aria-describedby={`${id}-hint${stale ? ` ${id}-stale` : ""}`}
                      onChange={(event) => onNoteChange(key, event.target.value ? { warning, text: event.target.value, scenario } : null)}
                    />
                    <small id={`${id}-hint`} className="field-hint">O registro não altera o cálculo nem homologa o parâmetro.</small>
                    {stale && (
                      <div className="audit-stale" id={`${id}-stale`}>
                        <span>O cenário mudou desde a última edição desta justificativa. Revise-a antes de utilizá-la.</span>
                        <button className="button button-secondary" type="button" onClick={() => onNoteChange(key, { ...note!, scenario })}>Confirmei a revisão</button>
                      </div>
                    )}
                    {step && <button className="button button-quiet" type="button" onClick={() => onGoToStep(step)}>Revisar no passo {step}</button>}
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </section>

      {inactiveNotes.length > 0 && (
        <details className="audit-section audit-previous">
          <summary>Justificativas de alertas ausentes do resultado ({inactiveNotes.length})</summary>
          <p>Os alertas abaixo não aparecem no resultado atual. As justificativas foram mantidas apenas para consulta nesta sessão.</p>
          {inactiveNotes.map(([key, note]) => (
            <div className="audit-previous-item" key={key}>
              <strong>{note.warning.message}</strong>
              <p>{note.text}</p>
              <button className="button button-danger" type="button" onClick={() => {
                if (window.confirm("Excluir esta justificativa anterior?")) onNoteChange(key, null);
              }}>Excluir justificativa</button>
            </div>
          ))}
        </details>
      )}
      <div className="panel-actions">
        <button className="button button-secondary" type="button" onClick={() => onGoToStep(3)}>← Voltar aos insumos</button>
        <span className="autosave-note">Exportação e visão analítica ainda não disponíveis.</span>
      </div>
    </section>
  );
}
