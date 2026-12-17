"use client";

import type {
  CalculationInput,
  CalculationResult,
  CompetenceResult,
  LinkedAccountResult,
  ReadjustmentResult,
  ReequilibriumResult,
  RepactuationResult,
  RenewalOptions,
  RenewalProjection,
  TaxTransitionOptions,
  TaxTransitionProjection,
  TaxTransitionYearRule,
  Warning,
} from "@/engine/types";
import { listTaxTransitionSchedule, projectTaxScheduleByCompetence } from "../../dist/src/engine/index.js";
import type { AppArea } from "./access-shell";

export type RepactuationDraft = {
  enabled: boolean;
  retroactiveMonths: number;
  inputIndex: string;
  inputIndexByPost: Record<string, string>;
  newSalaryBaseByPost: Record<string, string>;
  newBenefitsByPost: Record<string, { transportFare?: string; transportTripsPerDay?: string; foodAllowance?: string; employeeCoparticipation?: string }>;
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

type Props = {
  area: Exclude<AppArea, "pcfp" | "service-plan" | "analytics">;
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
  formatCurrency: (value: string) => string;
};

const labels: Record<Exclude<AppArea, "pcfp" | "service-plan" | "analytics">, { title: string; description: string }> = {
  "tax-transition": { title: "Revisão Tributária CBS/IBS", description: "Compare o cenário atual com premissas editáveis de transição, sem alterar o cálculo base." },
  repactuation: { title: "Simulação de Repactuação", description: "Atualize salários, benefícios e insumos por índices informados e examine diferenças mensais e retroativas." },
  readjustment: { title: "Reajuste em sentido estrito", description: "Aplique índice de preços após o interregno de 12 meses contado da data-base (art. 25, § 7º, da Lei nº 14.133/2021)." },
  rebalance: { title: "Reequilíbrio econômico-financeiro · revisão", description: "Quantifique a variação documentada de custos por componente e registre a memória da revisão (art. 25, § 5º, da Lei nº 14.133/2021)." },
  renewal: { title: "Renovação contratual · Ano 2+", description: "Projete a composição de custos para um ano de renovação com os expurgos configurados." },
  "linked-account": { title: "Conta-Depósito Vinculada", description: "Consulte a provisão orientativa por posto com base nos módulos e percentuais do cenário atual." },
};

function WarningList({ warnings }: { warnings: Warning[] }) {
  if (!warnings.length) return null;
  return <details className="result-messages warning-mêssages"><summary>{warnings.length} alerta(s) para conferir</summary><ul>{warnings.map((warning, index) => <li key={`${warning.code}-${warning.entityId ?? index}`}>{warning.message}</li>)}</ul></details>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small className="field-hint">{hint}</small>}</label>;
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

function TaxTransitionScheduleTable() {
  const schedule = listTaxTransitionSchedule();
  return <details className="parameter-editor" open>
    <summary>Cronograma oficial CBS/IBS por ano-calendário</summary>
    <p className="field-note">LC 214/2025 (texto compilado), ADCT arts. 125–130 e Resolução do Senado nº 61/2026. Os valores pendentes (2028 em diante) dependem de resolução do Senado Federal e não são fixados pelo motor; a tabela é orientativa e não homologa alíquotas nem substitui a resolução.</p>
    <div className="table-scroll"><table>
      <thead><tr><th>Ano</th><th>CBS</th><th>IBS / coeficiente</th><th>PIS/COFINS</th><th>ISS</th><th>Base legal</th></tr></thead>
      <tbody>{schedule.map((rule) => <tr key={rule.year}>
        <th>{rule.year}</th>
        <td>{rule.cbsRate === null ? "Pendente (resolução do Senado)" : schedulePercent(rule.cbsRate)}</td>
        <td>{scheduleIbsLabel(rule)}</td>
        <td>{rule.pisCofinsExtinto ? "Extintos" : "Integral (compensável)"}</td>
        <td>{scheduleIssLabel(rule)}</td>
        <td>{rule.legalBasis}</td>
      </tr>)}</tbody>
    </table></div>
  </details>;
}

function TaxScheduleProjectionTable({ input, taxOptions, formatCurrency }: { input: CalculationInput; taxOptions: TaxTransitionOptions; formatCurrency: (value: string) => string }) {
  let projection: ReturnType<typeof projectTaxScheduleByCompetence>;
  try {
    projection = projectTaxScheduleByCompetence(input, { taxTransition: taxOptions });
  } catch {
    return null;
  }
  const pendingLabel = (rate: string | null) => rate === null ? "Pendente" : schedulePercent(rate);
  return <details className="parameter-editor" open={projection.variesByCompetence || projection.pendingMonths > 0}>
    <summary>Preço mensal plurianual pelo cronograma oficial · {projection.years.length} ano(s) · {projection.pendingMonths > 0 ? `${projection.pendingMonths} mês(es) pendente(s) de resolução do Senado` : `total simulado ${formatCurrency(projection.simulatedPeriodTotal ?? "0.00")}`}</summary>
    <p className="field-note">Aplica por ano-calendário a taxa combinada (CBS + IBS) do cronograma oficial sobre a base antes dos tributos. Anos pendentes de resolução do Senado não recebem alíquota estimada nem valor simulado.</p>
    <div className="table-scroll"><table>
      <thead><tr><th>Ano</th><th>CBS</th><th>IBS</th><th>Taxa combinada</th><th>Valor mensal simulado</th><th>Diferença mensal</th></tr></thead>
      <tbody>{projection.years.map((year) => <tr key={year.year}>
        <th>{year.year}</th>
        <td>{pendingLabel(year.cbsRate)}</td>
        <td>{pendingLabel(year.ibsRate)}</td>
        <td>{year.combinedRate === null ? <span className="draft-tag">Pendente de resolução do Senado</span> : schedulePercent(year.combinedRate)}</td>
        <td>{year.simulatedMonthly === null ? "—" : formatCurrency(year.simulatedMonthly)}</td>
        <td>{year.monthlyDifference === null ? "—" : formatCurrency(year.monthlyDifference)}</td>
      </tr>)}</tbody>
    </table></div>
    <p className="field-hint">{projection.pendingMonths > 0
      ? `Projeção incompleta: ${projection.pendingMonths} de ${projection.totalMonths} competências em anos pendentes (${projection.pendingYears.join(", ")}).`
      : projection.variesByCompetence
        ? `O preço mensal varia entre competências: total vigente ${formatCurrency(projection.currentPeriodTotal)} e total simulado ${formatCurrency(projection.simulatedPeriodTotal ?? "0.00")} no período de ${projection.totalMonths} meses.`
        : "Preço mensal estável no período pelo cronograma oficial."}</p>
    <WarningList warnings={projection.warnings} />
  </details>;
}

export function ContractTools({ area, input, result, taxOptions, taxProjection, taxError, onTaxOptionsChange, renewalOptions, renewalProjection, renewalError, onRenewalOptionsChange, linkedAccount, repactuationDraft, repactuationProjection, repactuationError, onRepactuationChange, readjustmentDraft, readjustmentProjection, readjustmentError, onReadjustmentChange, reequilibriumDraft, reequilibriumProjection, reequilibriumError, onReequilibriumChange, competenceProjection, competenceError, formatCurrency }: Props) {
  const heading = labels[area];
  return <main className="app-shell contract-tools-page">
    <section className="intro"><p className="eyebrow">APOIO CONTRATUAL E AUDITORIA</p><h1>{heading.title}</h1><p>{heading.description}</p></section>
    <div className="notice" role="note"><span className="notice-icon" aria-hidden="true">i</span><p><strong>Dados desta sessão.</strong> As simulações não alteram a planilha base nem o PlanSnapshot. Os resultados são orientativos; confira premissas e documentos antes de usá-los.</p></div>

    {area === "tax-transition" && <section className="panel contract-tool-panel" aria-labelledby="tax-transition-heading">
      <div className="panel-heading"><div><p className="eyebrow">SIMULACAO OPCIONAL</p><h2 id="tax-transition-heading">Revisão Tributária · Transição CBS/IBS</h2></div><span className="draft-tag">Orientativa · não homologada</span></div>
      <p className="field-note">A variacao calculada não reconhece automaticamente direito a reequilibrio. Confira carga efetiva, elegibilidade e créditos com a documentação do contratado.</p>
      <TaxTransitionScheduleTable />
      <label className="toggle-field"><input type="checkbox" checked={taxOptions.enabled === true} onChange={(event) => onTaxOptionsChange({ enabled: event.target.checked })} /><span>Incluir simulação CBS/IBS</span></label>
      {taxOptions.enabled && <>
        <p className="field-note">Perfil considerado: <strong>{input.taxProfile.type.replaceAll("_", " ")}</strong>. As opcoes permanecem nesta sessão.</p>
        <div className="form-grid tax-fields">
          <Field label="Alíquota alvo CBS/IBS (%)"><input type="number" min="0" max="100" step="0.1" value={Number(taxOptions.targetRate ?? 0.063) * 100} onChange={(event) => onTaxOptionsChange({ targetRate: String(Math.max(0, Number(event.target.value)) / 100) })} /></Field>
          <Field label="Insumos estimados elegíveis (%)"><input type="number" min="0" max="100" step="0.1" value={Number(taxOptions.creditableInputShare ?? 0) * 100} onChange={(event) => onTaxOptionsChange({ creditableInputShare: String(Math.max(0, Number(event.target.value)) / 100) })} /></Field>
          <Field label="Crédito efetivo sobre insumos elegíveis (%)"><input type="number" min="0" max="100" step="0.1" value={Number(taxOptions.effectiveCreditRate ?? 0) * 100} onChange={(event) => onTaxOptionsChange({ effectiveCreditRate: String(Math.max(0, Number(event.target.value)) / 100) })} /></Field>
        </div>
        <label className="toggle-field"><input type="checkbox" checked={taxOptions.includeInIssBase === true} onChange={(event) => onTaxOptionsChange({ includeInIssBase: event.target.checked })} /><span>Incluir CBS/IBS estimado na base de cálculo do ISS</span></label>
        {input.taxProfile.type === "SIMPLES_ANEXO_IV" && <>
          <label className="toggle-field"><input type="checkbox" checked={taxOptions.hybridRegime === true} onChange={(event) => onTaxOptionsChange({ hybridRegime: event.target.checked })} /><span>Simular opção voluntária pelo Simples híbrido</span></label>
          {taxOptions.hybridRegime && <Field label="Outros tributos efetivos mantidos no Simples híbrido (%)"><input type="number" min="0" max="100" step="0.1" value={Number(taxOptions.hybridRetainedTaxRate ?? 0) * 100} onChange={(event) => onTaxOptionsChange({ hybridRetainedTaxRate: String(Math.max(0, Number(event.target.value)) / 100) })} /></Field>}
        </>}
        {taxProjection && <><div className="tool-result-grid" aria-live="polite">
          <div><span>Atual por mês</span><strong>{formatCurrency(taxProjection.currentMonthlyTotal)}</strong></div><div><span>Simulado por mês</span><strong>{formatCurrency(taxProjection.simulatedMonthlyTotal)}</strong></div>
          <div><span>Variação mensal</span><strong>{formatCurrency(taxProjection.monthlyDifference)} ({taxProjection.monthlyChangePercent ?? "—"}%)</strong></div><div><span>Variação anual</span><strong>{formatCurrency(taxProjection.annualDifference)}</strong></div>
          <div><span>Peso da mão de obra</span><strong>{taxProjection.laborSharePercent}%</strong></div><div><span>Peso dos insumos</span><strong>{taxProjection.inputsSharePercent}%</strong></div>
        </div><details className="parameter-editor"><summary>Detalhar variação por posto</summary><div className="table-scroll"><table><thead><tr><th>Posto</th><th>Atual/mês</th><th>Simulado/mês</th><th>Variação/mês</th><th>Variação/ano</th></tr></thead><tbody>{taxProjection.posts.map((post) => <tr key={post.postId}><th>{post.code}</th><td>{formatCurrency(post.currentMonthly)}</td><td>{formatCurrency(post.simulatedMonthly)}</td><td>{formatCurrency(post.monthlyDifference)}</td><td>{formatCurrency(post.annualDifference)}</td></tr>)}</tbody></table></div></details><WarningList warnings={taxProjection.warnings} /></>}
        {taxError && <p className="field-error" role="alert">{taxError}</p>}
      </>}
      {competenceProjection && <details className="parameter-editor" open={competenceProjection.variesByCompetence}><summary>Preço mensal por competência · {competenceProjection.months.length} meses · total {formatCurrency(competenceProjection.totalPeriod)}</summary><div className="table-scroll"><table><thead><tr><th>Competência</th><th>Valor mensal</th></tr></thead><tbody>{competenceProjection.months.map((month) => <tr key={month.competence}><th>{month.competence}</th><td>{formatCurrency(month.totalMonthly)}</td></tr>)}</tbody></table></div><p className="field-hint">{competenceProjection.variesByCompetence ? "O valor varia porque os parâmetros vigentes mudam entre competências." : "Parâmetros estáveis na vigência: valor constante por competência."}</p></details>}
      {competenceError && <p className="field-error" role="alert">{competenceError}</p>}
      {result.status !== "INVALID" && <TaxScheduleProjectionTable input={input} taxOptions={taxOptions} formatCurrency={formatCurrency} />}
    </section>}

    {area === "repactuation" && <section className="panel contract-tool-panel" aria-labelledby="repactuation-heading">
      <div className="panel-heading"><div><p className="eyebrow">RECOMPOSIÇÃO DE CUSTOS</p><h2 id="repactuation-heading">Repactuação</h2></div><span className="draft-tag">Simulação · não homologada</span></div>
      <p className="field-note">Informe os valores e índices da hipótese de repactuação. A simulação não confirma data-base, direito ou percentual aplicável.</p>
      <label className="toggle-field"><input type="checkbox" checked={repactuationDraft.enabled} onChange={(event) => onRepactuationChange({ enabled: event.target.checked })} /><span>Ativar simulação de repactuação</span></label>
      {repactuationDraft.enabled && <>
        <div className="form-grid">
          <Field label="Índice geral de insumos (%)"><input type="number" min="0" step="0.01" value={repactuationDraft.inputIndex} onChange={(event) => onRepactuationChange({ inputIndex: event.target.value })} /></Field>
          <Field label="Meses retroativos"><input type="number" min="0" step="1" value={repactuationDraft.retroactiveMonths} onChange={(event) => onRepactuationChange({ retroactiveMonths: Math.max(0, Math.floor(Number(event.target.value) || 0)) })} /></Field>
        </div>
        {input.posts.map((post) => <fieldset className="form-section" key={post.id}><legend>{post.code} · {post.role || "Posto"}</legend><div className="form-grid">
          <Field label="Novo salário-base (R$) · opcional"><input type="number" min="0" step="0.01" value={repactuationDraft.newSalaryBaseByPost[post.id] ?? ""} onChange={(event) => onRepactuationChange({ newSalaryBaseByPost: { ...repactuationDraft.newSalaryBaseByPost, [post.id]: event.target.value } })} placeholder={post.salaryBase} /></Field>
          <Field label="Índice de insumos deste posto (%) · opcional"><input type="number" min="0" step="0.01" value={repactuationDraft.inputIndexByPost[post.id] ?? ""} onChange={(event) => onRepactuationChange({ inputIndexByPost: { ...repactuationDraft.inputIndexByPost, [post.id]: event.target.value } })} placeholder={repactuationDraft.inputIndex || "0"} /></Field>
          <Field label="Nova tarifa de transporte (R$) · opcional"><input type="number" min="0" step="0.01" value={repactuationDraft.newBenefitsByPost[post.id]?.transportFare ?? ""} onChange={(event) => onRepactuationChange({ newBenefitsByPost: { ...repactuationDraft.newBenefitsByPost, [post.id]: { ...repactuationDraft.newBenefitsByPost[post.id], transportFare: event.target.value } } })} placeholder={post.benefits.transportFare} /></Field>
          <Field label="Novas viagens por dia (opcional)"><input type="number" min="0" step="1" value={repactuationDraft.newBenefitsByPost[post.id]?.transportTripsPerDay ?? ""} onChange={(event) => onRepactuationChange({ newBenefitsByPost: { ...repactuationDraft.newBenefitsByPost, [post.id]: { ...repactuationDraft.newBenefitsByPost[post.id], transportTripsPerDay: event.target.value } } })} placeholder={String(post.benefits.transportTripsPerDay)} /></Field>
          <Field label="Novo vale-alimentação (R$) · opcional"><input type="number" min="0" step="0.01" value={repactuationDraft.newBenefitsByPost[post.id]?.foodAllowance ?? ""} onChange={(event) => onRepactuationChange({ newBenefitsByPost: { ...repactuationDraft.newBenefitsByPost, [post.id]: { ...repactuationDraft.newBenefitsByPost[post.id], foodAllowance: event.target.value } } })} placeholder={post.benefits.foodAllowance} /></Field>
          <Field label="Nova coparticipação (R$) · opcional"><input type="number" min="0" step="0.01" value={repactuationDraft.newBenefitsByPost[post.id]?.employeeCoparticipation ?? ""} onChange={(event) => onRepactuationChange({ newBenefitsByPost: { ...repactuationDraft.newBenefitsByPost, [post.id]: { ...repactuationDraft.newBenefitsByPost[post.id], employeeCoparticipation: event.target.value } } })} /></Field>
        </div></fieldset>)}
        {repactuationProjection && <><div className="tool-result-grid" aria-live="polite"><div><span>Total vigente por mês</span><strong>{formatCurrency(repactuationProjection.currentMonthlyTotal)}</strong></div><div><span>Total revisado por mês</span><strong>{formatCurrency(repactuationProjection.revisedMonthlyTotal)}</strong></div><div><span>Variação mensal</span><strong>{formatCurrency(repactuationProjection.monthlyDifference)}</strong></div><div><span>Retroativo estimado ({repactuationProjection.retroactiveMonths} meses)</span><strong>{formatCurrency(repactuationProjection.retroactiveDifference)}</strong></div></div><div className="table-scroll"><table><thead><tr><th>Posto</th><th>Atual/mês</th><th>Revisado/mês</th><th>Variação/mês</th><th>Retroativo</th></tr></thead><tbody>{repactuationProjection.posts.map((post) => <tr key={post.postId}><th>{post.code}</th><td>{formatCurrency(post.currentMonthly)}</td><td>{formatCurrency(post.revisedMonthly)}</td><td>{formatCurrency(post.monthlyDifference)}</td><td>{formatCurrency(post.retroactiveDifference)}</td></tr>)}</tbody></table></div><WarningList warnings={repactuationProjection.warnings} /></>}
        {repactuationError && <p className="field-error" role="alert">{repactuationError}</p>}
      </>}
    </section>}

    {area === "readjustment" && <section className="panel contract-tool-panel" aria-labelledby="readjustment-heading">
      <div className="panel-heading"><div><p className="eyebrow">RECOMPOSIÇÃO DE CUSTOS</p><h2 id="readjustment-heading">Reajuste em sentido estrito</h2></div><span className="draft-tag">Simulação · não homologada</span></div>
      <p className="field-note">Índice de preços aplicado após o interregno mínimo de 12 meses contado da data-base (art. 25, § 7º, da Lei nº 14.133/2021). Em contratos DEMO o índice incide somente sobre os insumos do Módulo 5, com repercussão em custos indiretos, lucro e tributos (BDI).</p>
      <label className="toggle-field"><input type="checkbox" checked={readjustmentDraft.enabled} onChange={(event) => onReadjustmentChange({ enabled: event.target.checked })} /><span>Ativar simulação de reajuste</span></label>
      {readjustmentDraft.enabled && <>
        <div className="form-grid">
          <Field label="Índice aplicado">
            <select value={readjustmentDraft.indexName} onChange={(event) => onReadjustmentChange({ indexName: event.target.value })}>
              <option value="IPCA">IPCA</option>
              <option value="INPC">INPC</option>
              <option value="IGP-M">IGP-M</option>
              <option value="SETORIAL">Setorial / específico</option>
            </select>
          </Field>
          <Field label="Índice acumulado no período (%)" hint="Índice acumulado nos 12 meses contados da data-base.">
            <div className="input-suffix"><input type="number" min="0" step="0.01" value={readjustmentDraft.indexRate} onChange={(event) => onReadjustmentChange({ indexRate: event.target.value })} /><span>%</span></div>
          </Field>
          <Field label="Data-base (orçamento estimado)" hint="Marco inicial do interregno; vem do cenário base.">
            <input type="date" value={input.referenceDate} readOnly disabled />
          </Field>
          <Field label="Competência da aplicação" hint="Precisa observar ao menos 12 meses completos desde a data-base.">
            <input type="date" value={readjustmentDraft.applicationDate} onChange={(event) => onReadjustmentChange({ applicationDate: event.target.value })} />
          </Field>
          <Field label="Meses retroativos">
            <input type="number" min="0" step="1" value={readjustmentDraft.retroactiveMonths} onChange={(event) => onReadjustmentChange({ retroactiveMonths: Math.max(0, Math.floor(Number(event.target.value) || 0)) })} />
          </Field>
        </div>
        <label className="toggle-field"><input type="checkbox" checked={readjustmentDraft.applyToLabor} onChange={(event) => onReadjustmentChange({ applyToLabor: event.target.checked })} /><span>Aplicar o índice também à mão de obra · risco de bis in idem com a repactuação</span></label>
        {readjustmentProjection && <>
          <div className="tool-result-grid" aria-live="polite">
            <div><span>Interregno apurado</span><strong>{readjustmentProjection.monthsBetween} meses</strong></div>
            <div><span>Total vigente por mês</span><strong>{formatCurrency(readjustmentProjection.currentMonthlyTotal)}</strong></div>
            <div><span>Total reajustado por mês</span><strong>{formatCurrency(readjustmentProjection.readjustedMonthlyTotal)}</strong></div>
            <div><span>Variação mensal</span><strong>{formatCurrency(readjustmentProjection.monthlyDifference)}</strong></div>
            <div><span>Variação anual</span><strong>{formatCurrency(readjustmentProjection.annualDifference)}</strong></div>
            <div><span>Retroativo estimado ({readjustmentProjection.retroactiveMonths} meses)</span><strong>{formatCurrency(readjustmentProjection.retroactiveDifference)}</strong></div>
          </div>
          <div className="table-scroll"><table><thead><tr><th>Posto</th><th>Atual/mês</th><th>Reajustado/mês</th><th>Variação/mês</th><th>Retroativo</th></tr></thead><tbody>{readjustmentProjection.posts.map((post) => <tr key={post.postId}><th>{post.code}</th><td>{formatCurrency(post.currentMonthly)}</td><td>{formatCurrency(post.readjustedMonthly)}</td><td>{formatCurrency(post.monthlyDifference)}</td><td>{formatCurrency(post.retroactiveDifference)}</td></tr>)}</tbody></table></div>
          <WarningList warnings={readjustmentProjection.warnings} />
        </>}
        {readjustmentError && <p className="field-error" role="alert">{readjustmentError}</p>}
      </>}
    </section>}

    {area === "rebalance" && <section className="panel contract-tool-panel" aria-labelledby="rebalance-heading">
      <div className="panel-heading"><div><p className="eyebrow">RECOMPOSIÇÃO DE CUSTOS</p><h2 id="rebalance-heading">Reequilíbrio econômico-financeiro · revisão</h2></div><span className="draft-tag">Simulação · não homologada</span></div>
      <p className="field-note">Quantifica a variação documentada de custos por componente (art. 25, § 5º, da Lei nº 14.133/2021). O motor não reconhece o direito: registre o fato imprevisível, a data e os documentos que instruem o processo.</p>
      <label className="toggle-field"><input type="checkbox" checked={reequilibriumDraft.enabled} onChange={(event) => onReequilibriumChange({ enabled: event.target.checked })} /><span>Ativar simulação de reequilíbrio/revisão</span></label>
      {reequilibriumDraft.enabled && <>
        <div className="form-grid">
          <Field label="Variação da mão de obra (%)" hint="Incide sobre o salário-base e as bases de adicionais informadas.">
            <div className="input-suffix"><input type="number" min="-100" step="0.01" value={reequilibriumDraft.laborVariation} onChange={(event) => onReequilibriumChange({ laborVariation: event.target.value })} /><span>%</span></div>
          </Field>
          <Field label="Variação dos benefícios (%)" hint="Incide sobre VT, VA e coparticipação.">
            <div className="input-suffix"><input type="number" min="-100" step="0.01" value={reequilibriumDraft.benefitsVariation} onChange={(event) => onReequilibriumChange({ benefitsVariation: event.target.value })} /><span>%</span></div>
          </Field>
          <Field label="Variação dos insumos (%)" hint="Incide sobre os preços unitários do Módulo 5.">
            <div className="input-suffix"><input type="number" min="-100" step="0.01" value={reequilibriumDraft.inputsVariation} onChange={(event) => onReequilibriumChange({ inputsVariation: event.target.value })} /><span>%</span></div>
          </Field>
          <Field label="Meses retroativos">
            <input type="number" min="0" step="1" value={reequilibriumDraft.retroactiveMonths} onChange={(event) => onReequilibriumChange({ retroactiveMonths: Math.max(0, Math.floor(Number(event.target.value) || 0)) })} />
          </Field>
          <Field label="Causa declarada">
            <select value={reequilibriumDraft.cause} onChange={(event) => onReequilibriumChange({ cause: event.target.value })}>
              <option value="FATO_IMPREVISIVEL">Fato imprevisível</option>
              <option value="ALTERACAO_LEGAL">Alteração legal ou tributária</option>
              <option value="OUTRA">Outra causa documentada</option>
            </select>
          </Field>
        </div>
        <Field label="Memória / justificativa da revisão" hint="Registre o fato, a data e os documentos; o texto fica apenas nesta sessão.">
          <textarea rows={3} value={reequilibriumDraft.justification} onChange={(event) => onReequilibriumChange({ justification: event.target.value })} placeholder="Ex.: majoração de tributo pela LC nº 214/2025 a partir de 01/2027; documentos fiscais anexados." />
        </Field>
        {reequilibriumProjection && <>
          <div className="tool-result-grid" aria-live="polite">
            <div><span>Total vigente por mês</span><strong>{formatCurrency(reequilibriumProjection.currentMonthlyTotal)}</strong></div>
            <div><span>Total revisado por mês</span><strong>{formatCurrency(reequilibriumProjection.revisedMonthlyTotal)}</strong></div>
            <div><span>Variação mensal</span><strong>{formatCurrency(reequilibriumProjection.monthlyDifference)}</strong></div>
            <div><span>Retroativo estimado ({reequilibriumProjection.retroactiveMonths} meses)</span><strong>{formatCurrency(reequilibriumProjection.retroactiveDifference)}</strong></div>
          </div>
          <div className="table-scroll"><table><thead><tr><th>Posto</th><th>Atual/mês</th><th>Revisado/mês</th><th>Variação/mês</th><th>Retroativo</th></tr></thead><tbody>{reequilibriumProjection.posts.map((post) => <tr key={post.postId}><th>{post.code}</th><td>{formatCurrency(post.currentMonthly)}</td><td>{formatCurrency(post.revisedMonthly)}</td><td>{formatCurrency(post.monthlyDifference)}</td><td>{formatCurrency(post.retroactiveDifference)}</td></tr>)}</tbody></table></div>
          <WarningList warnings={reequilibriumProjection.warnings} />
        </>}
        {reequilibriumError && <p className="field-error" role="alert">{reequilibriumError}</p>}
      </>}
    </section>}

    {area === "renewal" && <section className="panel contract-tool-panel" aria-labelledby="renewal-heading">
      <div className="panel-heading"><div><p className="eyebrow">APOIO CONTRATUAL</p><h2 id="renewal-heading">Renovação (Ano 2+)</h2></div><span className="draft-tag">Projeção orientativa</span></div>
      <div className="form-grid">
        <Field label="Ano projetado"><input type="number" min="2" step="1" value={renewalOptions.year ?? 2} onChange={(event) => onRenewalOptionsChange({ year: Math.max(2, Math.floor(Number(event.target.value) || 2)) })} /></Field>
        <Field label="Fator residual do aviso indenizado (%)"><input type="number" min="0" max="100" step="1" value={Number(renewalOptions.residualIndemnifiedNoticeFactor ?? 0.1) * 100} onChange={(event) => onRenewalOptionsChange({ residualIndemnifiedNoticeFactor: String(Math.max(0, Math.min(100, Number(event.target.value) || 0)) / 100) })} /></Field>
      </div>
      <label className="toggle-field"><input type="checkbox" checked={renewalOptions.zeroWorkedNotice !== false} onChange={(event) => onRenewalOptionsChange({ zeroWorkedNotice: event.target.checked })} /><span>Expurgar aviso prévio trabalhado e reflexos configurados</span></label>
      <label className="toggle-field"><input type="checkbox" checked={renewalOptions.zeroAmortizableInputs !== false} onChange={(event) => onRenewalOptionsChange({ zeroAmortizableInputs: event.target.checked })} /><span>Expurgar equipamentos e insumos amortizáveis; preservar materiais e itens recorrentes</span></label>
      {renewalProjection && <><div className="tool-result-grid" aria-live="polite"><div><span>Mensal base</span><strong>{formatCurrency(renewalProjection.baseMonthlyTotal)}</strong></div><div><span>Mensal renovado</span><strong>{formatCurrency(renewalProjection.renewedMonthlyTotal)}</strong></div><div><span>Economia mensal projetada</span><strong>{formatCurrency(renewalProjection.monthlyEconomy)}</strong></div><div><span>Economia anual projetada</span><strong>{formatCurrency(renewalProjection.annualEconomy)}</strong></div></div><WarningList warnings={renewalProjection.warnings} /></>}
      {renewalError && <p className="field-error" role="alert">{renewalError}</p>}
    </section>}

    {area === "linked-account" && <section className="panel contract-tool-panel" aria-labelledby="linked-account-heading">
      <div className="panel-heading"><div><p className="eyebrow">APOIO CONTRATUAL E AUDITORIA</p><h2 id="linked-account-heading">Conta-Depósito Vinculada</h2></div><span className="draft-tag">Provisão orientativa</span></div>
      <p className="field-note">Composição baseada nos módulos calculados: 13º, férias + 1/3, multa do FGTS e taxa efetiva do Modulo 2.2. Confira o instrumento contratual e as regras aplicáveis.</p>
      {linkedAccount && <><div className="tool-result-grid"><div><span>Retenção mensal estimada</span><strong>{formatCurrency(linkedAccount.monthlyRetention)}</strong></div><div><span>Retenção anual estimada</span><strong>{formatCurrency(linkedAccount.annualRetention)}</strong></div></div><div className="table-scroll"><table><thead><tr><th>Posto</th><th>13º</th><th>Férias + 1/3</th><th>Multa FGTS</th><th>Taxa efetiva M2.2</th><th>Retenção mensal</th><th>Retenção anual</th></tr></thead><tbody>{linkedAccount.posts.map((post) => <tr key={post.postId}><th>{post.code}</th><td>{formatCurrency(post.thirteenthSalary)}</td><td>{formatCurrency(post.vacationPlusThird)}</td><td>{formatCurrency(post.fgtsTerminationFine)}</td><td>{(Number(post.module22EffectiveRate) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%</td><td>{formatCurrency(post.monthlyRetentionContract)}</td><td>{formatCurrency(post.annualRetentionContract)}</td></tr>)}</tbody></table></div><WarningList warnings={linkedAccount.warnings} /></>}
      {result.status === "INVALID" && <p className="field-error" role="alert">Corrija os dados inválidos da planilha base para calcular a provisão.</p>}
    </section>}
    <p className="autosave-note">Os dados desta ferramenta permanecem na sessão e não são gravados no PlanSnapshot.</p>
  </main>;
}
