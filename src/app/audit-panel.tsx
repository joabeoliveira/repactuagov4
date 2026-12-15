"use client";

import type { CalculationInput, CalculationResult, LinkedAccountResult, ReadjustmentResult, RepactuationResult, RenewalProjection, TaxTransitionProjection, Warning } from "@/engine/types";
import { Decimal } from "@/engine/decimal";
import type { CctLibraryRecord } from "./cct-library-panel";

export type AuditNote = { warning: Warning; text: string; scenario: string };
export type AuditNotes = Record<string, AuditNote>;

type Props = {
  input: CalculationInput;
  result: CalculationResult;
  notes: AuditNotes;
  onNoteChange: (key: string, note: AuditNote | null) => void;
  onGoToStep: (step: 1 | 2 | 3) => void;
  benefitReferences?: Record<string, { source: string; date: string }>;
  cctRecords?: CctLibraryRecord[];
  renewalProjection?: RenewalProjection;
  taxTransitionProjection?: TaxTransitionProjection;
  repactuationProjection?: RepactuationResult;
  readjustmentProjection?: ReadjustmentResult;
  linkedAccountProjection?: LinkedAccountResult;
};

type FillingCheck = { id: string; title: string; detail: string; step: 1 | 2 | 3 };

function isPositive(value: string | number | undefined): boolean {
  if (value === undefined) return false;
  try { return new Decimal(value).gt(0); }
  catch { return false; }
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function fillingChecks(input: CalculationInput, benefitReferences: NonNullable<Props["benefitReferences"]>, cctRecords: CctLibraryRecord[]): FillingCheck[] {
  const checks: FillingCheck[] = [];
  const items = [
    ...input.globalInputs.map((item, index) => ({ item, postId: undefined as string | undefined, itemIndex: `global:${index}` })),
    ...input.posts.flatMap((post) => (post.inputs ?? []).map((item, index) => ({ item, postId: post.id, itemIndex: `${post.id}:${index}` }))),
  ];

  for (const { item, postId, itemIndex } of items) {
    const label = item.label?.trim() || item.code || "Insumo";
    const id = item.id ?? item.code ?? `${label}:${itemIndex}`;
    const target = postId ? ` (posto ${input.posts.find((post) => post.id === postId)?.code ?? postId})` : "";
    const hasPricedQuantity = isPositive(item.quantity) && isPositive(item.unitValue);

    if (hasPricedQuantity && !item.unit?.trim()) {
      checks.push({
        id: `unit:${id}:${postId ?? "global"}`,
        title: `Unidade do insumo não informada: ${label}${target}`,
        detail: "Informe a unidade usada para descrever a quantidade e o preço unitário. Esta verificação não avalia se a unidade é adequada ao objeto.",
        step: 3,
      });
    }
    if (hasPricedQuantity && !item.allocationReason?.trim()) {
      checks.push({
        id: `allocation-reason:${id}:${postId ?? "global"}`,
        title: `Fundamento da alocação não informado: ${label}${target}`,
        detail: "Registre a justificativa ou o documento usado para definir a alocação do insumo. O sistema não valida o fundamento informado.",
        step: 3,
      });
    }
    if (item.priceSource?.trim() && !item.researchedAt?.trim()) {
      checks.push({
        id: `source-review:${id}:${postId ?? "global"}`,
        title: `Fonte de preço ainda não conferida: ${label}${target}`,
        detail: "Registre a data em que você abriu e conferiu a fonte. A data informada pela fonte é um dado separado e não substitui essa conferência.",
        step: 3,
      });
    }
    if (hasPricedQuantity && item.priceSource?.trim() && !item.sourceDate?.trim()) {
      checks.push({
        id: `source-date-missing:${id}:${postId ?? "global"}`,
        title: `Data indicada pela fonte não informada: ${label}${target}`,
        detail: "Se a fonte apresentar uma data, registre-a separadamente da data em que você consultou a fonte.",
        step: 3,
      });
    }
    if (item.sourceDate && !isIsoDate(item.sourceDate)) {
      checks.push({
        id: `source-date-invalid:${id}:${postId ?? "global"}`,
        title: `Data indicada pela fonte inválida: ${label}${target}`,
        detail: "Confira a data cadastrada. A data da fonte e a data em que você a consultou são campos distintos.",
        step: 3,
      });
    }
    if (item.researchedAt && !isIsoDate(item.researchedAt)) {
      checks.push({
        id: `research-date-invalid:${id}:${postId ?? "global"}`,
        title: `Data de consulta inválida: ${label}${target}`,
        detail: "Confira a data em que a fonte foi consultada.",
        step: 3,
      });
    }
    if (item.sourceDate && isIsoDate(item.sourceDate) && isIsoDate(input.referenceDate) && item.sourceDate > input.referenceDate) {
      checks.push({
        id: `source-date:${id}:${postId ?? "global"}`,
        title: `Data da fonte posterior à data de referência: ${label}${target}`,
        detail: "Confira se a data informada pela fonte é adequada à data de referência do cenário. Esta conferência compara somente as datas cadastradas.",
        step: 3,
      });
    }
    if (item.certificateExpiresAt && isIsoDate(item.certificateExpiresAt) && isIsoDate(input.referenceDate) && item.certificateExpiresAt < input.referenceDate) {
      checks.push({
        id: `certificate-date:${id}:${postId ?? "global"}`,
        title: `Validade informada anterior à data de referência: ${label}${target}`,
        detail: "Confira a validade diretamente no documento e na fonte oficial. Este aviso compara as datas informadas e não valida o CA nem o certificado.",
        step: 3,
      });
    }
  }

  for (const post of input.posts) {
    const benefits = post.benefits;
    if (isPositive(benefits.transportFare) && isPositive(benefits.transportTripsPerDay) && !benefits.transportRoute?.trim()) {
      checks.push({
        id: `transport-route:${post.id}`,
        title: `Trajeto do vale-transporte não informado · ${post.code}`,
        detail: "Se o benefício se aplicar a este posto, registre o trajeto usado para conferir a tarifa e a quantidade de deslocamentos.",
        step: 3,
      });
    }
    if (isPositive(benefits.foodAllowance) && !benefits.agreementReference?.trim()) {
      checks.push({
        id: `agreement-reference:${post.id}`,
        title: `Referência coletiva do vale-alimentação não informada · ${post.code}`,
        detail: "Se aplicável, registre a CCT, o ACT ou outro documento usado como referência. Esta tela não interpreta nem valida a regra coletiva.",
        step: 3,
      });
    }
    for (const [kind, label, amount] of [
      ["transport", "vale-transporte", benefits.transportFare],
      ["food", "vale-alimentação", benefits.foodAllowance],
    ] as const) {
      const reference = benefitReferences[`${post.id}:${kind}`];
      if (isPositive(amount) && !reference?.source?.trim()) {
        checks.push({
          id: `benefit-source:${kind}:${post.id}`,
          title: `Fonte do ${label} não informada · ${post.code}`,
          detail: "Registre o documento ou a fonte consultada para este valor. O sistema não confirma a autenticidade nem a vigência da referência.",
          step: 3,
        });
      } else if (isPositive(amount) && reference?.source?.trim() && !reference.date) {
        checks.push({
          id: `benefit-date:${kind}:${post.id}`,
          title: `Data de consulta da fonte do ${label} não informada · ${post.code}`,
          detail: "Registre quando a referência foi consultada. Esta data documenta a conferência e não valida o conteúdo da fonte.",
          step: 3,
        });
      } else if (isPositive(amount) && reference?.date && !isIsoDate(reference.date)) {
        checks.push({
          id: `benefit-date-invalid:${kind}:${post.id}`,
          title: `Data de consulta inválida para o ${label} · ${post.code}`,
          detail: "Confira a data registrada no campo de referência.",
          step: 3,
        });
      }
    }
  }

  for (const record of cctRecords) {
    const identifier = record.mediatorRegistration || record.id;
    if (record.status === "PENDENTE_CONFERENCIA") {
      checks.push({
        id: `cct-pending:${record.id}`,
        title: `Referência de CCT aguarda conferência · ${identifier}`,
        detail: "Confira o documento, o registro, a categoria e a vigência na fonte oficial. O cadastro contém metadados e não representa validação ou homologação da CCT.",
        step: 1,
      });
    }
    if (isIsoDate(record.validFrom) && isIsoDate(record.validTo) && isIsoDate(input.referenceDate)
      && (input.referenceDate < record.validFrom || input.referenceDate > record.validTo)) {
      checks.push({
        id: `cct-date:${record.id}`,
        title: `Data de referência fora da vigência cadastrada da CCT · ${identifier}`,
        detail: "Compare as datas registradas com o documento original. Esta verificação compara metadados e não identifica qual CCT se aplica ao posto.",
        step: 1,
      });
    }
  }

  return checks;
}

function warningKey(warning: Warning): string {
  return JSON.stringify([warning.code, warning.severity, warning.entityId ?? "", warning.message]);
}

function warningStep(warning: Warning): 1 | 2 | 3 | undefined {
  if (warning.code === "PARAMETER_NOT_HOMOLOGATED" || warning.code === "VT_DISCOUNT_MISSING") return 1;
  if (["INSALUBRITY_BASE_MISSING", "NIGHT_BASE_MISSING", "VT_NET_VALUE_CLAMPED_TO_ZERO", "ADDITIONALS_CUMULATION_REQUIRES_REVIEW"].includes(warning.code)) return 2;
  if (["INSUMO_WITHOUT_PRICE_SOURCE", "RESIDUAL_VALUE_EXCEEDS_UNIT_VALUE"].includes(warning.code)) return 3;
  return undefined;
}

function warningCategory(warning: Warning): string {
  if (warning.code.startsWith("TAX_TRANSITION_")) return "Revisão tributária CBS/IBS";
  if (warning.code.startsWith("RENEWAL_")) return "Renovação";
  if (warning.code.startsWith("TAX_") || warning.code.includes("FGTS_FINE")) return "Tributação e rescisão";
  if (warning.code === "ADDITIONALS_CUMULATION_REQUIRES_REVIEW") return "Adicionais";
  return "Conferência do cálculo";
}

function brl(value: string): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value));
}

function percent(value: string | null): string {
  return value === null ? "—" : `${value}%`;
}

export function AuditPanel({ input, result, notes, onNoteChange, onGoToStep, benefitReferences = {}, cctRecords = [], renewalProjection, taxTransitionProjection, repactuationProjection, readjustmentProjection, linkedAccountProjection }: Props) {
  const allWarnings = [...result.warnings, ...(renewalProjection?.warnings ?? []), ...(taxTransitionProjection?.warnings ?? []), ...(repactuationProjection?.warnings ?? []), ...(readjustmentProjection?.warnings ?? []), ...(linkedAccountProjection?.warnings ?? [])];
  const grouped = new Map<string, { warning: Warning; count: number }>();
  for (const warning of allWarnings) {
    const key = warningKey(warning);
    const previous = grouped.get(key);
    grouped.set(key, { warning, count: (previous?.count ?? 0) + 1 });
  }
  const scenario = JSON.stringify(input);
  const inactiveNotes = Object.entries(notes).filter(([key, note]) => note.text.trim() && !grouped.has(key));
  const checks = fillingChecks(input, benefitReferences, cctRecords);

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
        <h3>Alertas do motor <span className="audit-count">{allWarnings.length}</span></h3>
        {allWarnings.length === 0 ? (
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
                    <span className="audit-category">{warningCategory(warning)}</span>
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

      {renewalProjection && (
        <section className="audit-section">
          <h3>Renovação contratual · Ano {renewalProjection.year}</h3>
          <p>
            Projeção orientativa: mensal base <strong>R$ {renewalProjection.baseMonthlyTotal}</strong>,
            renovado <strong>R$ {renewalProjection.renewedMonthlyTotal}</strong> e economia mensal
            <strong> R$ {renewalProjection.monthlyEconomy}</strong>.
          </p>
          <p>Economia anual projetada: <strong>R$ {renewalProjection.annualEconomy}</strong>. O expurgo de insumos é configurável e não representa conclusão jurídica automática.</p>
          {renewalProjection.rubrics.some((rubric) => !new Decimal(rubric.difference).isZero()) && (
            <ul className="audit-errors">
              {renewalProjection.rubrics.filter((rubric) => !new Decimal(rubric.difference).isZero()).map((rubric) => (
                <li key={`${rubric.module}:${rubric.code}`}>
                  {rubric.label}: base R$ {rubric.baseValue}, renovado R$ {rubric.renewedValue}, economia R$ {rubric.economy}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {repactuationProjection && (
        <section className="audit-section">
          <h3>{"Simula\u00e7\u00e3o de repactua\u00e7\u00e3o"}</h3>
          <p>Comparativo orientativo: mensal vigente <strong>{brl(repactuationProjection.currentMonthlyTotal)}</strong>, revisado <strong>{brl(repactuationProjection.revisedMonthlyTotal)}</strong>, variação mensal <strong>{brl(repactuationProjection.monthlyDifference)}</strong> e retroativo estimado <strong>{brl(repactuationProjection.retroactiveDifference)}</strong>.</p>
        </section>
      )}

      {readjustmentProjection && (
        <section className="audit-section">
          <h3>Simulação de reajuste</h3>
          <p>
            Variação orientativa: índice informado <strong>{new Decimal(readjustmentProjection.indexRate).times(100).toFixed(4)}%</strong>,
            base {readjustmentProjection.base === "CONTRACT_TOTAL" ? "preço contratual consolidado após o Módulo 6" : "não selecionada"},
            mensal atual <strong>{brl(readjustmentProjection.currentMonthlyTotal)}</strong>,
            reajustado <strong>{brl(readjustmentProjection.adjustedMonthlyTotal)}</strong> e variação mensal <strong>{brl(readjustmentProjection.monthlyDifference)}</strong>.
          </p>
          <p>Variação anual estimada: <strong>{brl(readjustmentProjection.annualDifference)}</strong>; retroativo estimado ({readjustmentProjection.retroactiveMonths} meses): <strong>{brl(readjustmentProjection.retroactiveDifference)}</strong>.</p>
          <p className="field-note">A simulação não comprova fonte, data-base, interregno, elegibilidade ou direito ao reajuste. Confira o contrato e os dados do período.</p>
        </section>
      )}

      {linkedAccountProjection && (
        <section className="audit-section">
          <h3>{"Conta-Dep\u00f3sito Vinculada"}</h3>
          <p>Provisão estimada: <strong>{brl(linkedAccountProjection.monthlyRetention)}</strong> por mês e <strong>{brl(linkedAccountProjection.annualRetention)}</strong> por ano, conforme M2.1, multa FGTS e taxa efetiva M2.2.</p>
          <details><summary>Composição por posto</summary><ul>{linkedAccountProjection.posts.map((post) => <li key={post.postId}>{post.code}: 13º {brl(post.thirteenthSalary)}, férias + 1/3 {brl(post.vacationPlusThird)}, multa FGTS {brl(post.fgtsTerminationFine)}, M2.2 {percent(String(new Decimal(post.module22EffectiveRate).times(100)))}.</li>)}</ul></details>
        </section>
      )}

      {taxTransitionProjection && (
        <section className="audit-section tax-transition-summary">
          <h3>Revisão Tributária · Transição CBS/IBS</h3>
          <p>Simulação orientativa com alíquota alvo de {(Number(taxTransitionProjection.targetRate) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% e regime {taxRegimeLabel(taxTransitionProjection.currentRegime)}{taxTransitionProjection.hybridRegime ? " · híbrido" : ""}.</p>
          <dl className="tax-transition-summary-grid">
            <div><dt>Mensal atual</dt><dd>{brl(taxTransitionProjection.currentMonthlyTotal)}</dd></div>
            <div><dt>Mensal simulado</dt><dd>{brl(taxTransitionProjection.simulatedMonthlyTotal)}</dd></div>
            <div><dt>Variação mensal</dt><dd>{brl(taxTransitionProjection.monthlyDifference)} · {percent(taxTransitionProjection.monthlyChangePercent)}</dd></div>
            <div><dt>Variação anual</dt><dd>{brl(taxTransitionProjection.annualDifference)} · {percent(taxTransitionProjection.annualChangePercent)}</dd></div>
            <div><dt>Peso da mão de obra</dt><dd>{taxTransitionProjection.laborSharePercent}%</dd></div>
            <div><dt>Peso dos insumos</dt><dd>{taxTransitionProjection.inputsSharePercent}%</dd></div>
            <div><dt>Insumos considerados elegíveis</dt><dd>{brl(taxTransitionProjection.creditableInputsMonthly)}/mês</dd></div>
            <div><dt>Crédito efetivo estimado</dt><dd>{brl(taxTransitionProjection.effectiveCreditMonthly)}/mês</dd></div>
          </dl>
          <details className="tax-transition-posts">
            <summary>Variação por posto</summary>
            <div className="tax-transition-table-wrap">
              <table>
                <thead><tr><th scope="col">Posto</th><th scope="col">Atual/mês</th><th scope="col">Simulado/mês</th><th scope="col">Variação/mês</th><th scope="col">Variação/mês %</th><th scope="col">Variação/ano</th><th scope="col">Variação/ano %</th></tr></thead>
                <tbody>{taxTransitionProjection.posts.map((post) => (
                  <tr key={post.postId}><th scope="row">{post.code}</th><td>{brl(post.currentMonthly)}</td><td>{brl(post.simulatedMonthly)}</td><td>{brl(post.monthlyDifference)}</td><td>{percent(post.monthlyChangePercent)}</td><td>{brl(post.annualDifference)}</td><td>{percent(post.annualChangePercent)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </details>
          <p className="field-note">A variação não comprova carga efetiva, créditos nem direito a reequilíbrio. Confira documentos fiscais, memória do contratado e condições contratuais; a análise é individualizada.</p>
        </section>
      )}

      <section className="audit-section">
        <h3>Conferências de preenchimento <span className="audit-count">{checks.length}</span></h3>
        <p>Verificações automáticas dos dados informados. Elas não validam regras legais, documentos ou conformidade.</p>
        {checks.length === 0 ? (
          <p>Nenhuma inconsistência foi identificada nestes campos. Isso não significa aprovação ou conformidade do cenário.</p>
        ) : (
          <div className="audit-list">
            {checks.map((check) => (
              <details className="audit-item" key={check.id}>
                <summary>
                  <span className="audit-badge audit-info">Conferir</span>
                  <span>{check.title}</span>
                  <span className="audit-expand" aria-hidden="true">＋</span>
                </summary>
                <div className="audit-item-body">
                  <p>{check.detail}</p>
                  <button className="button button-quiet" type="button" onClick={() => onGoToStep(check.step)}>Revisar no passo {check.step}</button>
                </div>
              </details>
            ))}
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
        <span className="autosave-note">Exportação XLSX inicial disponível no resumo; PDF/A e visão analítica pendentes.</span>
      </div>
    </section>
  );
}

function taxRegimeLabel(regime: TaxTransitionProjection["currentRegime"]): string {
  switch (regime) {
    case "LUCRO_PRESUMIDO": return "Lucro Presumido";
    case "LUCRO_REAL": return "Lucro Real";
    case "SIMPLES_ANEXO_IV": return "Simples Nacional · Anexo IV";
    case "DESONERADO_CPRB": return "Desoneração · CPRB";
  }
}
