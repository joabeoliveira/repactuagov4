"use client";

import { Decimal } from "../../dist/src/engine/index.js";
import type {
  CalculationInput,
  CalculationResult,
  LinkedAccountResult,
  RepactuationResult,
  ReadjustmentResult,
  RenewalOptions,
  RenewalProjection,
  TaxTransitionOptions,
  TaxTransitionProjection,
  Warning,
} from "@/engine/types";
import type { AppArea } from "./access-shell";
import { CurrencyInput } from "./currency-input";

function percentInput(value: string | number | undefined): string {
  try { return new Decimal(String(value ?? 0)).times(100).toDecimalPlaces(2).toString(); }
  catch { return "0"; }
}

function percentFraction(value: string): string {
  try { return new Decimal(value.trim() || "0").div(100).toString(); }
  catch { return "0"; }
}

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
  indexRatePercent: string;
  retroactiveMonths: number;
  contractTotalBaseSelected: boolean;
};

type Props = {
  area: Exclude<AppArea, "pcfp">;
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
  formatCurrency: (value: string) => string;
};

const labels: Record<Exclude<AppArea, "pcfp">, { title: string; description: string }> = {
  "tax-transition": { title: "Revisão Tributária CBS/IBS", description: "Compare o cenário atual com premissas editáveis de transição, sem alterar o cálculo base." },
  repactuation: { title: "Simulação de Repactuação", description: "Atualize salários, benefícios e insumos por índices informados e examine diferenças mensais e retroativas." },
  readjustment: { title: "Simulação de Reajuste", description: "Simule um índice acumulado sobre a base contratual consolidada, separada da repactuação de custos." },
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

export function ContractTools({ area, input, result, taxOptions, taxProjection, taxError, onTaxOptionsChange, renewalOptions, renewalProjection, renewalError, onRenewalOptionsChange, linkedAccount, repactuationDraft, repactuationProjection, repactuationError, onRepactuationChange, readjustmentDraft, readjustmentProjection, readjustmentError, onReadjustmentChange, formatCurrency }: Props) {
  const heading = labels[area];
  return <main className="app-shell contract-tools-page">
    <section className="intro"><p className="eyebrow">APOIO CONTRATUAL E AUDITORIA</p><h1>{heading.title}</h1><p>{heading.description}</p></section>
    <div className="notice" role="note"><span className="notice-icon" aria-hidden="true">i</span><p><strong>Dados desta sessão.</strong> As simulações não alteram a planilha base nem o PlanSnapshot. Os resultados são orientativos; confira premissas e documentos antes de usá-los.</p></div>

    {area === "tax-transition" && <section className="panel contract-tool-panel" aria-labelledby="tax-transition-heading">
      <div className="panel-heading"><div><p className="eyebrow">SIMULACAO OPCIONAL</p><h2 id="tax-transition-heading">Revisão Tributária · Transição CBS/IBS</h2></div><span className="draft-tag">Orientativa · não homologada</span></div>
      <p className="field-note">A variacao calculada não reconhece automaticamente direito a reequilibrio. Confira carga efetiva, elegibilidade e créditos com a documentação do contratado.</p>
      <label className="toggle-field"><input type="checkbox" checked={taxOptions.enabled === true} onChange={(event) => onTaxOptionsChange({ enabled: event.target.checked })} /><span>Incluir simulação CBS/IBS</span></label>
      {taxOptions.enabled && <>
        <p className="field-note">Perfil considerado: <strong>{input.taxProfile.type.replaceAll("_", " ")}</strong>. As opcoes permanecem nesta sessão.</p>
        <div className="form-grid tax-fields">
          <Field label="Alíquota alvo CBS/IBS (%)"><input type="number" min="0" max="100" step="0.1" value={percentInput(taxOptions.targetRate ?? 0.063)} onChange={(event) => onTaxOptionsChange({ targetRate: percentFraction(event.target.value) })} /></Field>
          <Field label="Insumos estimados elegíveis (%)"><input type="number" min="0" max="100" step="0.1" value={percentInput(taxOptions.creditableInputShare)} onChange={(event) => onTaxOptionsChange({ creditableInputShare: percentFraction(event.target.value) })} /></Field>
          <Field label="Crédito efetivo sobre insumos elegíveis (%)"><input type="number" min="0" max="100" step="0.1" value={percentInput(taxOptions.effectiveCreditRate)} onChange={(event) => onTaxOptionsChange({ effectiveCreditRate: percentFraction(event.target.value) })} /></Field>
        </div>
        <label className="toggle-field"><input type="checkbox" checked={taxOptions.includeInIssBase === true} onChange={(event) => onTaxOptionsChange({ includeInIssBase: event.target.checked })} /><span>Incluir CBS/IBS estimado na base de cálculo do ISS</span></label>
        {input.taxProfile.type === "SIMPLES_ANEXO_IV" && <>
          <label className="toggle-field"><input type="checkbox" checked={taxOptions.hybridRegime === true} onChange={(event) => onTaxOptionsChange({ hybridRegime: event.target.checked })} /><span>Simular opção voluntária pelo Simples híbrido</span></label>
          {taxOptions.hybridRegime && <Field label="Outros tributos efetivos mantidos no Simples híbrido (%)"><input type="number" min="0" max="100" step="0.1" value={percentInput(taxOptions.hybridRetainedTaxRate)} onChange={(event) => onTaxOptionsChange({ hybridRetainedTaxRate: percentFraction(event.target.value) })} /></Field>}
        </>}
        {taxProjection && <><div className="tool-result-grid" aria-live="polite">
          <div><span>Atual por mês</span><strong>{formatCurrency(taxProjection.currentMonthlyTotal)}</strong></div><div><span>Simulado por mês</span><strong>{formatCurrency(taxProjection.simulatedMonthlyTotal)}</strong></div>
          <div><span>Variação mensal</span><strong>{formatCurrency(taxProjection.monthlyDifference)} ({taxProjection.monthlyChangePercent ?? "—"}%)</strong></div><div><span>Variação anual</span><strong>{formatCurrency(taxProjection.annualDifference)}</strong></div>
          <div><span>Peso da mão de obra</span><strong>{taxProjection.laborSharePercent}%</strong></div><div><span>Peso dos insumos</span><strong>{taxProjection.inputsSharePercent}%</strong></div>
        </div><details className="parameter-editor"><summary>Detalhar variação por posto</summary><div className="table-scroll"><table><thead><tr><th>Posto</th><th>Atual/mês</th><th>Simulado/mês</th><th>Variação/mês</th><th>Variação/ano</th></tr></thead><tbody>{taxProjection.posts.map((post) => <tr key={post.postId}><th>{post.code}</th><td>{formatCurrency(post.currentMonthly)}</td><td>{formatCurrency(post.simulatedMonthly)}</td><td>{formatCurrency(post.monthlyDifference)}</td><td>{formatCurrency(post.annualDifference)}</td></tr>)}</tbody></table></div></details><WarningList warnings={taxProjection.warnings} /></>}
        {taxError && <p className="field-error" role="alert">{taxError}</p>}
      </>}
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
          <Field label="Novo salário-base (R$) · opcional"><CurrencyInput id={`repactuation-salary-${post.id}`} value={repactuationDraft.newSalaryBaseByPost[post.id] ?? post.salaryBase} onChange={(value) => onRepactuationChange({ newSalaryBaseByPost: { ...repactuationDraft.newSalaryBaseByPost, [post.id]: value } })} /></Field>
          <Field label="Índice de insumos deste posto (%) · opcional"><input type="number" min="0" step="0.01" value={repactuationDraft.inputIndexByPost[post.id] ?? ""} onChange={(event) => onRepactuationChange({ inputIndexByPost: { ...repactuationDraft.inputIndexByPost, [post.id]: event.target.value } })} placeholder={repactuationDraft.inputIndex || "0"} /></Field>
          <Field label="Nova tarifa de transporte (R$) · opcional"><CurrencyInput id={`repactuation-fare-${post.id}`} value={repactuationDraft.newBenefitsByPost[post.id]?.transportFare ?? post.benefits.transportFare} onChange={(value) => onRepactuationChange({ newBenefitsByPost: { ...repactuationDraft.newBenefitsByPost, [post.id]: { ...repactuationDraft.newBenefitsByPost[post.id], transportFare: value } } })} /></Field>
          <Field label="Novas viagens por dia (opcional)"><input type="number" min="0" step="1" value={repactuationDraft.newBenefitsByPost[post.id]?.transportTripsPerDay ?? ""} onChange={(event) => onRepactuationChange({ newBenefitsByPost: { ...repactuationDraft.newBenefitsByPost, [post.id]: { ...repactuationDraft.newBenefitsByPost[post.id], transportTripsPerDay: event.target.value } } })} placeholder={String(post.benefits.transportTripsPerDay)} /></Field>
          <Field label="Novo vale-alimentação (R$) · opcional"><CurrencyInput id={`repactuation-food-${post.id}`} value={repactuationDraft.newBenefitsByPost[post.id]?.foodAllowance ?? post.benefits.foodAllowance} onChange={(value) => onRepactuationChange({ newBenefitsByPost: { ...repactuationDraft.newBenefitsByPost, [post.id]: { ...repactuationDraft.newBenefitsByPost[post.id], foodAllowance: value } } })} /></Field>
          <Field label="Nova coparticipação (R$) · opcional"><CurrencyInput id={`repactuation-copart-${post.id}`} value={repactuationDraft.newBenefitsByPost[post.id]?.employeeCoparticipation ?? post.benefits.employeeCoparticipation} onChange={(value) => onRepactuationChange({ newBenefitsByPost: { ...repactuationDraft.newBenefitsByPost, [post.id]: { ...repactuationDraft.newBenefitsByPost[post.id], employeeCoparticipation: value } } })} /></Field>
        </div></fieldset>)}
        {repactuationProjection && <><div className="tool-result-grid" aria-live="polite"><div><span>Total vigente por mês</span><strong>{formatCurrency(repactuationProjection.currentMonthlyTotal)}</strong></div><div><span>Total revisado por mês</span><strong>{formatCurrency(repactuationProjection.revisedMonthlyTotal)}</strong></div><div><span>Variação mensal</span><strong>{formatCurrency(repactuationProjection.monthlyDifference)}</strong></div><div><span>Retroativo estimado ({repactuationProjection.retroactiveMonths} meses)</span><strong>{formatCurrency(repactuationProjection.retroactiveDifference)}</strong></div></div><div className="table-scroll"><table><thead><tr><th>Posto</th><th>Atual/mês</th><th>Revisado/mês</th><th>Variação/mês</th><th>Retroativo</th></tr></thead><tbody>{repactuationProjection.posts.map((post) => <tr key={post.postId}><th>{post.code}</th><td>{formatCurrency(post.currentMonthly)}</td><td>{formatCurrency(post.revisedMonthly)}</td><td>{formatCurrency(post.monthlyDifference)}</td><td>{formatCurrency(post.retroactiveDifference)}</td></tr>)}</tbody></table></div><WarningList warnings={repactuationProjection.warnings} /></>}
        {repactuationError && <p className="field-error" role="alert">{repactuationError}</p>}
      </>}
    </section>}

    {area === "readjustment" && <section className="panel contract-tool-panel" aria-labelledby="readjustment-heading">
      <div className="panel-heading"><div><p className="eyebrow">RECOMPOSIÇÃO DE CUSTOS</p><h2 id="readjustment-heading">Reajuste em sentido estrito</h2></div><span className="draft-tag">Simulação orientativa</span></div>
      <p className="field-note">Informe o índice acumulado e os meses retroativos. O índice só é aplicado quando a base do preço contratual consolidado está explicitamente marcada. Confira fonte do índice, data-base, interregno e elegibilidade no contrato.</p>
      <label className="toggle-field"><input type="checkbox" checked={readjustmentDraft.enabled} onChange={(event) => onReadjustmentChange({ enabled: event.target.checked })} /><span>Ativar simulação de reajuste</span></label>
      {readjustmentDraft.enabled && <>
        <div className="form-grid">
          <Field label="Índice acumulado (%)"><input type="number" min="-99.99" step="0.01" value={readjustmentDraft.indexRatePercent} onChange={(event) => onReadjustmentChange({ indexRatePercent: event.target.value })} /></Field>
          <Field label="Meses retroativos"><input type="number" min="0" step="1" value={readjustmentDraft.retroactiveMonths} onChange={(event) => onReadjustmentChange({ retroactiveMonths: Math.max(0, Math.floor(Number(event.target.value) || 0)) })} /></Field>
        </div>
        <label className="toggle-field"><input type="checkbox" checked={readjustmentDraft.contractTotalBaseSelected} onChange={(event) => onReadjustmentChange({ contractTotalBaseSelected: event.target.checked })} /><span>Aplicar ao preço contratual total após o Módulo 6</span></label>
        <p className="field-note">Sem esta seleção, o resultado permanece sem aplicação do índice. A simulação não confirma direito, fonte oficial, data-base ou cumprimento do interregno e não substitui a análise do contrato.</p>
        {readjustmentProjection && <><div className="tool-result-grid" aria-live="polite"><div><span>Total vigente por mês</span><strong>{formatCurrency(readjustmentProjection.currentMonthlyTotal)}</strong></div><div><span>Total reajustado por mês</span><strong>{formatCurrency(readjustmentProjection.adjustedMonthlyTotal)}</strong></div><div><span>Variação mensal</span><strong>{formatCurrency(readjustmentProjection.monthlyDifference)}</strong></div><div><span>Variação anual</span><strong>{formatCurrency(readjustmentProjection.annualDifference)}</strong></div><div><span>Retroativo estimado ({readjustmentProjection.retroactiveMonths} meses)</span><strong>{formatCurrency(readjustmentProjection.retroactiveDifference)}</strong></div></div><div className="table-scroll"><table><thead><tr><th>Posto</th><th>Atual/mês</th><th>Reajustado/mês</th><th>Variação/mês</th><th>Retroativo</th></tr></thead><tbody>{readjustmentProjection.posts.map((post) => <tr key={post.postId}><th>{post.code}</th><td>{formatCurrency(post.currentMonthly)}</td><td>{formatCurrency(post.adjustedMonthly)}</td><td>{formatCurrency(post.monthlyDifference)}</td><td>{formatCurrency(post.retroactiveDifference)}</td></tr>)}</tbody></table></div><WarningList warnings={readjustmentProjection.warnings} /></>}
        {readjustmentError && <p className="field-error" role="alert">{readjustmentError}</p>}
      </>}
      <p className="autosave-note">Quando configurada, a simulação é recalculada no servidor e incluída na aba de Reajuste do XLSX.</p>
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
      {result.status === "INVALID" && <p className="field-error">Corrija os dados inválidos da planilha base para calcular a provisão.</p>}
    </section>}
    <p className="autosave-note">Os dados desta ferramenta permanecem na sessão e não são gravados no PlanSnapshot.</p>
  </main>;
}
