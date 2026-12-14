"use client";

import type { CalculationInput, ContractResult, InputItem, TaxTransitionOptions, TaxTransitionProjection } from "@/engine/types";
import { useState, type ReactNode } from "react";
import { CurrencyInput } from "./currency-input";
import { AiSuggestions } from "./ai-suggestions";
import type { AiFieldCandidate, AiFieldCategory, AiFieldDescriptor } from "./ai-field-assistance";

type Props = {
  input: CalculationInput;
  contractResult?: ContractResult;
  benefitReferences?: BenefitReferenceMap;
  onBenefitReferenceChange?: (key: string, field: BenefitReferenceField, value: string) => void;
  onChange: (items: InputItem[]) => void;
  onBenefitsChange: (postId: string, field: BenefitField, value: string) => void;
  renderAiHelp: (category: AiFieldCategory, fields: AiFieldDescriptor[], onAccept: (candidates: AiFieldCandidate[]) => void) => ReactNode;
  onBack: () => void;
  onNext: () => void;
  formatCurrency: (value: string) => string;
  taxTransitionOptions: TaxTransitionOptions;
  taxTransitionProjection?: TaxTransitionProjection;
  taxTransitionError?: string;
  onTaxTransitionOptionsChange: (patch: Partial<TaxTransitionOptions>) => void;
};

type BenefitField = "transportFare" | "transportTripsPerDay" | "foodAllowance" | "employeeCoparticipation" | "transportRoute" | "agreementReference";
type InputTab = "materials" | "uniforms" | "epis" | "transport" | "food";
type BenefitReferenceField = "source" | "date";
type BenefitReferenceMap = Record<string, { source: string; date: string }>;
const EMPTY_BENEFIT_REFERENCES: BenefitReferenceMap = {};

const inputTabs: Array<{ id: InputTab; label: string }> = [
  { id: "materials", label: "Materiais" },
  { id: "uniforms", label: "Uniformes" },
  { id: "epis", label: "EPIs" },
  { id: "transport", label: "Vale-transporte" },
  { id: "food", label: "Vale-alimentação" },
];

function tabForItem(item: InputItem): InputTab {
  const category = (item.category ?? "").toLocaleUpperCase("pt-BR");
  if (category.includes("UNIFORME")) return "uniforms";
  if (category === "EPI" || category.includes("EQUIPAMENTO_PROTECAO")) return "epis";
  return "materials";
}

function categoryOptions(tab: InputTab) {
  if (tab === "uniforms" || tab === "epis") return [
    ["UNIFORMES", "Uniforme"],
    ["EPI", "Equipamento de proteção individual"],
    ["UNIFORMES_EPI", "Uniformes e EPIs (categoria legada)"],
  ] as const;
  return [["MATERIAIS", "Material de consumo"], ["EQUIPAMENTOS", "Equipamento e depreciação"]] as const;
}

function isValidDecimalCandidate(value: string | null, positive: boolean): value is string {
  if (value === null || value.trim() === "" || !Number.isFinite(Number(value))) return false;
  return positive ? Number(value) > 0 : Number(value) >= 0;
}

export function InputsEditor({ input, contractResult, benefitReferences = EMPTY_BENEFIT_REFERENCES, onBenefitReferenceChange, onChange, onBenefitsChange, renderAiHelp, onBack, onNext, formatCurrency, taxTransitionOptions, taxTransitionProjection, taxTransitionError, onTaxTransitionOptionsChange }: Props) {
  const [activeTab, setActiveTab] = useState<InputTab>("materials");
  const items = input.globalInputs;
  function itemsForTab(tab: InputTab) {
    return items.flatMap((item, index) => tabForItem(item) === tab ? [{ item, index }] : []);
  }

  function update(index: number, patch: Partial<InputItem>) {
    onChange(items.map((item, current) => current === index ? { ...item, ...patch } : item));
  }

  function add() {
    let number = items.length + 1;
    while (items.some((item) => item.id === `insumo-${number}`)) number++;
    const category = categoryOptions(activeTab)[0][0];
    onChange([...items, {
      id: `insumo-${number}`, label: "", category, allocation: "EMPLOYEE",
      postId: input.posts[0]?.id, eligiblePostIds: [], quantity: "1", unitValue: "0",
      residualValue: "0", usefulLifeMonths: "12", replacementFrequencyMonths: activeTab === "uniforms" || activeTab === "epis" ? "12" : undefined,
      priceSource: "", researchedAt: "", allocationReason: "",
    }]);
  }

  function remove(index: number) {
    if (window.confirm("Remover este insumo? Os dados preenchidos nele serão perdidos.")) {
      onChange(items.filter((_, current) => current !== index));
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">PASSO 3 DE 4</p>
          <h2>Insumos e benefícios</h2>
        </div>
        {activeTab !== "transport" && activeTab !== "food" && <button className="button button-primary" type="button" onClick={add}>＋ Adicionar {activeTab === "materials" ? "material" : activeTab === "uniforms" ? "uniforme" : "EPI"}</button>}
      </div>
      <p className="section-lead">
        Preencha cada categoria separadamente. Estes dados compõem o cenário demonstrativo e permanecem somente nesta sessão.
      </p>
      <div className="stepper input-tabs" role="tablist" aria-label="Categorias de insumos e benefícios" onKeyDown={(event) => {
        const current = inputTabs.findIndex((tab) => tab.id === activeTab);
        const next = event.key === "ArrowRight" ? (current + 1) % inputTabs.length : event.key === "ArrowLeft" ? (current + inputTabs.length - 1) % inputTabs.length : event.key === "Home" ? 0 : event.key === "End" ? inputTabs.length - 1 : -1;
        const target = inputTabs[next];
        if (next >= 0 && target) { event.preventDefault(); setActiveTab(target.id); document.getElementById(`inputs-tab-${target.id}`)?.focus(); }
      }}>
        {inputTabs.map((tab) => <button key={tab.id} id={`inputs-tab-${tab.id}`} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls={`inputs-panel-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1} className={`step-button ${activeTab === tab.id ? "step-active" : ""}`} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>)}
      </div>
      {inputTabs.map((tab) => {
        const visibleItems = itemsForTab(tab.id);
        return <div key={tab.id} id={`inputs-panel-${tab.id}`} role="tabpanel" tabIndex={0} aria-labelledby={`inputs-tab-${tab.id}`} hidden={activeTab !== tab.id}>
      {tab.id === "transport" || tab.id === "food" ? (
        <BenefitsTab tab={tab.id} posts={input.posts} daysPerMonth={String(input.contract.workingDaysPerMonth)} contractResult={contractResult} onChange={onBenefitsChange} renderAiHelp={renderAiHelp} formatCurrency={formatCurrency} references={benefitReferences} onReferenceChange={(postId, benefit, field, value) => {
          onBenefitReferenceChange?.(`${postId}:${benefit}`, field, value);
        }} />
      ) : (
        <>
          {tab.id === "materials" && <>
            <p className="field-note">Para materiais de consumo, informe a quantidade usada por mês. Para equipamentos, informe a vida útil estimada. O resumo mensal considera preço e alocação; revise descrição, unidade e fonte.</p>
            <AiSuggestions posts={input.posts} formatCurrency={formatCurrency} categories={["MATERIAIS", "EQUIPAMENTOS"]} categoryLabel="materiais e equipamentos" onAdd={(item) => onChange([...items, item])} />
          </>}
          {tab.id === "uniforms" && <>
            <p className="field-note">Informe quantidade, preço e intervalo de reposição do uniforme. O custo mensal é calculado automaticamente; os parâmetros são editáveis e demonstrativos.</p>
            <AiSuggestions posts={input.posts} formatCurrency={formatCurrency} categories={["UNIFORMES_EPI"]} itemCategoryOverride="UNIFORMES" categoryLabel="uniformes" onAdd={(item) => onChange([...items, item])} />
          </>}
          {tab.id === "epis" && <>
            <p className="field-note">Registre unidade, quantidade, preço e intervalo de reposição do EPI. Especificação, CA e validade são complementos opcionais para ajudar na conferência.</p>
            <AiSuggestions posts={input.posts} formatCurrency={formatCurrency} categories={["UNIFORMES_EPI"]} itemCategoryOverride="EPI" categoryLabel="equipamentos de proteção individual" onAdd={(item) => onChange([...items, item])} />
          </>}
          {visibleItems.some(({ item }) => item.category === "UNIFORMES_EPI") && <p className="field-note">Há itens da categoria antiga “Uniformes e EPIs”. Eles permanecem visíveis para revisão; selecione um tipo específico para classificá-los nesta aba.</p>}
      {visibleItems.length === 0 ? (
        <p className="empty-inputs">Nenhum item nesta categoria. Adicione um item para incluí-lo no Módulo 5; é possível continuar sem itens.</p>
      ) : (
        <div className="posts-list">
          {visibleItems.map(({ item, index }) => {
            const itemId = item.id ?? `item-${index}`;
            const id = `${itemId}-${tab.id}`;
            const allocation = item.allocation ?? (item.postId ? "EMPLOYEE" : "GLOBAL");
            const invalid = (value: string, positive = false) => value.trim() === "" || !Number.isFinite(Number(value)) || (positive ? Number(value) <= 0 : Number(value) < 0);
            const noEligiblePosts = allocation === "GLOBAL" && !(item.eligiblePostIds ?? []).some((postId) => input.posts.some((post) => post.id === postId && Number(post.quantity) * Number(post.coverageFactor) > 0));
            const noPost = allocation !== "GLOBAL" && !input.posts.some((post) => post.id === item.postId);
            const linkedPost = allocation === "GLOBAL" ? undefined : input.posts.find((post) => post.id === item.postId);
            const entries = contractResult?.posts.flatMap((post) => {
              const row = post.contractModules?.find((module) => module.code === "M5")?.rubrics.find((rubric) => rubric.code === `M5_${item.code ?? item.id ?? 0}`);
              return row ? [{ post, row }] : [];
            }) ?? [];
            const fieldPrefix = linkedPost ? `Posto ${linkedPost.code} · ` : "";
            const itemCategory = (item.category ?? "").toLocaleUpperCase("pt-BR");
            const isConsumable = itemCategory === "MATERIAIS";
            const isEquipment = itemCategory === "EQUIPAMENTOS";
            const usesReplacementInterval = itemCategory === "UNIFORMES" || itemCategory === "EPI";
            const assistanceFields: AiFieldDescriptor[] = [
              { key: "label", label: `${fieldPrefix}Descrição do item`, value: item.label ?? "", kind: "text" },
              { key: "quantity", label: `${fieldPrefix}${isConsumable ? "Quantidade mensal" : "Quantidade"}`, value: item.quantity, kind: "decimal" },
              { key: "unit", label: `${fieldPrefix}Unidade`, value: item.unit ?? "", kind: "text" },
              { key: "technicalSpecification", label: `${fieldPrefix}Especificação técnica`, value: item.technicalSpecification ?? "", kind: "text" },
              { key: "unitValue", label: `${fieldPrefix}Preço unitário (fonte obrigatória)`, value: item.unitValue, kind: "decimal" },
              { key: "allocationReason", label: `${fieldPrefix}Fundamento da alocação`, value: item.allocationReason ?? "", kind: "text" },
            ];
            if (isEquipment) assistanceFields.push({ key: "usefulLifeMonths", label: `${fieldPrefix}Vida útil em meses`, value: item.usefulLifeMonths ?? "", kind: "decimal" });
            if (usesReplacementInterval) assistanceFields.push({ key: "replacementFrequencyMonths", label: `${fieldPrefix}Intervalo de reposição em meses`, value: item.replacementFrequencyMonths ?? "", kind: "decimal" });
            if (tab.id === "uniforms") {
              assistanceFields.push(
                { key: "sizeReference", label: `${fieldPrefix}Tamanho ou grade`, value: item.sizeReference ?? "", kind: "text" },
                { key: "replacementFrequencyMonths", label: `${fieldPrefix}Intervalo de reposição em meses`, value: item.replacementFrequencyMonths ?? "", kind: "decimal" },
              );
            }
            if (tab.id === "epis") {
              assistanceFields.push(
                { key: "sizeReference", label: `${fieldPrefix}Tamanho ou grade`, value: item.sizeReference ?? "", kind: "text" },
                { key: "replacementFrequencyMonths", label: `${fieldPrefix}Intervalo de reposição em meses`, value: item.replacementFrequencyMonths ?? "", kind: "decimal" },
                { key: "certificateNumber", label: `${fieldPrefix}Certificado de Aprovação (CA)`, value: item.certificateNumber ?? "", kind: "text" },
                { key: "certificateExpiresAt", label: `${fieldPrefix}Validade informada do CA`, value: item.certificateExpiresAt ?? "", kind: "text" },
              );
            }
            return (
              <article className="post-card input-card" key={`${itemId}-${tab.id}`}>
                <div className="post-card-heading">
                  <div className="post-number">{String(index + 1).padStart(2, "0")}</div>
                  <div className="post-heading-title">
                    <p className="eyebrow">{tab.label.toLocaleUpperCase("pt-BR")} · ITEM {index + 1}</p>
                    <h3>{item.label || "Novo insumo"}</h3>
                  </div>
                  <button className="button button-danger" type="button" onClick={() => remove(index)} aria-label={`Remover insumo ${item.label || index + 1}`}>Remover</button>
                </div>
                <div className="input-card-content">
                  <div className="form-grid">
                    <InputField id={`${id}-label`} label="Descrição">
                      <input id={`${id}-label`} value={item.label ?? ""} placeholder="Ex.: Luvas de proteção" onChange={(event) => update(index, { label: event.target.value })} />
                    </InputField>
                    <InputField id={`${id}-category`} label="Tipo de item">
                      <select id={`${id}-category`} value={item.category ?? categoryOptions(tab.id)[0][0]} onChange={(event) => update(index, { category: event.target.value })}>
                        {categoryOptions(tab.id).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                      </select>
                    </InputField>
                    {tab.id === "materials" && <>
                      <InputField id={`${id}-unit`} label="Unidade de fornecimento">
                        <select id={`${id}-unit`} value={item.unit ?? "UN"} onChange={(event) => update(index, { unit: event.target.value })}>
                          {["UN", "peça", "par", "kit", "caixa", "pacote", "litro", "kg", "metro", "m²"].map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                        </select>
                      </InputField>
                      <InputField id={`${id}-specification`} label="Especificação técnica">
                        <input id={`${id}-specification`} value={item.technicalSpecification ?? ""} placeholder="Ex.: material, dimensão ou desempenho" onChange={(event) => update(index, { technicalSpecification: event.target.value })} />
                      </InputField>
                    </>}
                    {tab.id === "uniforms" && <>
                      <InputField id={`${id}-unit`} label="Unidade do uniforme">
                        <select id={`${id}-unit`} value={item.unit ?? "peça"} onChange={(event) => update(index, { unit: event.target.value })}>
                          {["peça", "par", "kit", "conjunto"].map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                        </select>
                      </InputField>
                      <InputField id={`${id}-size`} label="Tamanho ou grade">
                        <input id={`${id}-size`} value={item.sizeReference ?? ""} placeholder="Ex.: grade a definir por equipe" onChange={(event) => update(index, { sizeReference: event.target.value })} />
                      </InputField>
                    </>}
                    {tab.id === "epis" && <>
                      <InputField id={`${id}-unit`} label="Unidade do EPI">
                        <select id={`${id}-unit`} value={item.unit ?? "peça"} onChange={(event) => update(index, { unit: event.target.value })}>
                          {["peça", "par", "kit", "conjunto"].map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                        </select>
                      </InputField>
                      <InputField id={`${id}-specification`} label="Especificação / risco coberto">
                        <input id={`${id}-specification`} value={item.technicalSpecification ?? ""} placeholder="Descreva conforme a especificação da contratação" onChange={(event) => update(index, { technicalSpecification: event.target.value })} />
                      </InputField>
                      <InputField id={`${id}-size`} label="Tamanho ou grade">
                        <input id={`${id}-size`} value={item.sizeReference ?? ""} placeholder="Ex.: grade a definir por equipe" onChange={(event) => update(index, { sizeReference: event.target.value })} />
                      </InputField>
                      <InputField id={`${id}-ca`} label="Certificado de Aprovação (CA)">
                        <input id={`${id}-ca`} value={item.certificateNumber ?? ""} onChange={(event) => update(index, { certificateNumber: event.target.value })} />
                        <small className="field-hint">Informe conforme embalagem ou registro oficial; a aplicação não consulta nem valida o CA.</small>
                      </InputField>
                      <InputField id={`${id}-ca-expiry`} label="Validade informada do CA">
                        <input id={`${id}-ca-expiry`} type="date" value={item.certificateExpiresAt ?? ""} onChange={(event) => update(index, { certificateExpiresAt: event.target.value })} />
                        <small className="field-hint">Confira a situação e validade em fonte oficial antes de usar.</small>
                      </InputField>
                    </>}
                    <InputField id={`${id}-allocation`} label="Modalidade de alocação">
                      <select id={`${id}-allocation`} value={allocation} aria-describedby={`${id}-allocation-hint`} onChange={(event) => {
                        const value = event.target.value;
                        if (value === "EMPLOYEE" || value === "POST" || value === "GLOBAL") update(index, { allocation: value });
                      }}>
                        <option value="EMPLOYEE">Por empregado</option>
                        <option value="POST">Por posto</option>
                        <option value="GLOBAL">Global · rateio por empregados elegíveis</option>
                      </select>
                      <small className="field-hint" id={`${id}-allocation-hint`}>
                        {allocation === "EMPLOYEE" ? "Multiplicado pela quantidade de postos e pelo fator de cobertura." : allocation === "POST" ? "Multiplicado apenas pela quantidade de postos." : "O valor total mensal é dividido proporcionalmente entre os postos selecionados."}
                      </small>
                    </InputField>
                    {allocation !== "GLOBAL" && (
                      <InputField id={`${id}-post`} label="Posto vinculado">
                        <select id={`${id}-post`} value={item.postId ?? ""} aria-invalid={noPost} aria-describedby={noPost ? `${id}-post-error` : undefined} onChange={(event) => update(index, { postId: event.target.value })}>
                          <option value="">Selecione um posto</option>
                          {input.posts.map((post) => <option value={post.id} key={post.id}>{post.code} · {post.role || "Sem função"}</option>)}
                        </select>
                        {noPost && <small id={`${id}-post-error`} className="field-error">Selecione um posto válido.</small>}
                      </InputField>
                    )}
                    <InputField id={`${id}-quantity`} label={isConsumable ? `Consumo mensal ${allocation === "GLOBAL" ? "total do contrato" : allocation === "POST" ? "por posto" : "por empregado"}` : "Quantidade por empregado ou posto"}>
                      <input id={`${id}-quantity`} type="number" min="0" step="0.01" value={item.quantity} aria-invalid={invalid(item.quantity)} aria-describedby={invalid(item.quantity) ? `${id}-quantity-error` : undefined} onChange={(event) => update(index, { quantity: event.target.value })} />
                      {invalid(item.quantity) && <small id={`${id}-quantity-error`} className="field-error">Informe uma quantidade não negativa.</small>}
                {isConsumable && <small className="field-hint">Consumo mensal estimado. O custo é quantidade × preço unitário.</small>}
                    </InputField>
                    <InputField id={`${id}-unit`} label="Valor unitário (R$)">
                      <CurrencyInput id={`${id}-unit`} value={item.unitValue} onChange={(value) => update(index, { unitValue: value })} />
                    </InputField>
                    {isEquipment && <InputField id={`${id}-life`} label="Vida útil estimada (meses)">
                      <input id={`${id}-life`} type="number" min="0.01" step="0.01" value={item.usefulLifeMonths ?? "12"} aria-invalid={invalid(item.usefulLifeMonths ?? "12", true)} aria-describedby={invalid(item.usefulLifeMonths ?? "12", true) ? `${id}-life-error` : undefined} onChange={(event) => update(index, { usefulLifeMonths: event.target.value })} />
                      {invalid(item.usefulLifeMonths ?? "12", true) && <small id={`${id}-life-error`} className="field-error">Informe uma vida útil maior que zero.</small>}
                      <small className="field-hint">O custo mensal é quantidade × preço ÷ vida útil. O valor residual fica zerado.</small>
                    </InputField>}
                    {usesReplacementInterval && <InputField id={`${id}-replacement-frequency`} label="Intervalo de reposição (meses)">
                      <input id={`${id}-replacement-frequency`} type="number" min="0.01" step="0.1" value={item.replacementFrequencyMonths ?? "12"} onChange={(event) => update(index, { replacementFrequencyMonths: event.target.value })} />
                      <small className="field-hint">O custo mensal é quantidade × preço ÷ intervalo de reposição.</small>
                    </InputField>}
                    <InputField id={`${id}-source`} label="Fonte do preço (não verificada)">
                      <input id={`${id}-source`} value={item.priceSource ?? ""} onChange={(event) => update(index, { priceSource: event.target.value })} />
                    </InputField>
                    <InputField id={`${id}-source-date`} label="Data informada pela fonte (não verificada)">
                      <input id={`${id}-source-date`} type="date" value={item.sourceDate ?? ""} onChange={(event) => update(index, { sourceDate: event.target.value })} />
                      <small className="field-hint">Data atribuída à referência; confirme-a diretamente na fonte.</small>
                    </InputField>
                    <InputField id={`${id}-researched-date`} label="Data em que você conferiu a fonte">
                      <input id={`${id}-researched-date`} type="date" value={item.researchedAt ?? ""} onChange={(event) => update(index, { researchedAt: event.target.value })} />
                    </InputField>
                    <InputField id={`${id}-reason`} label="Fundamento da alocação">
                      <input id={`${id}-reason`} value={item.allocationReason ?? ""} placeholder="Ex.: termo de referência" onChange={(event) => update(index, { allocationReason: event.target.value })} />
                    </InputField>
                  </div>
                  {allocation === "GLOBAL" && (
                    <fieldset className="allocation-posts" aria-describedby={noEligiblePosts ? `${id}-eligible-error` : undefined}>
                      <legend>Postos elegíveis ao rateio</legend>
                      <p className="field-note">Selecione ao menos um. O peso de cada posto é sua quantidade multiplicada pelo fator de cobertura; nenhuma categoria é excluída automaticamente.</p>
                      {noEligiblePosts && <p id={`${id}-eligible-error`} className="field-error">Selecione posto com quantidade de empregados elegíveis maior que zero.</p>}
                      {input.posts.map((post) => (
                        <label className="toggle-field" key={post.id}>
                          <input type="checkbox" checked={(item.eligiblePostIds ?? []).includes(post.id)} onChange={(event) => {
                            const selected = item.eligiblePostIds ?? [];
                            update(index, { eligiblePostIds: event.target.checked ? [...selected, post.id] : selected.filter((postId) => postId !== post.id) });
                          }} />
                          <span>{post.code} · {post.role || "Sem função"} ({post.quantity} × {post.coverageFactor})</span>
                        </label>
                      ))}
                    </fieldset>
                  )}
                  <div className="form-section">
                    <h4>Ajuda para preencher este item</h4>
                    <p className="field-note">A IA pode sugerir descrição, unidade e parâmetros demonstrativos. Preços, CA e validade exigem conferência em fonte adequada; nada é aplicado até sua confirmação.</p>
                    {renderAiHelp(tab.id === "uniforms" ? "UNIFORMES" : tab.id === "epis" ? "EPIS" : "MATERIAIS", assistanceFields, (candidates) => {
                      const accepted: Partial<InputItem> = {};
                      for (const candidate of candidates) {
                        if (candidate.suggestion === null || candidate.currentValue !== String(item[candidate.fieldKey as keyof InputItem] ?? "")) continue;
                        if (candidate.fieldKey === "label") accepted.label = candidate.suggestion;
                        if (candidate.fieldKey === "allocationReason") accepted.allocationReason = candidate.suggestion;
                        if (candidate.fieldKey === "unit") accepted.unit = candidate.suggestion;
                        if (candidate.fieldKey === "technicalSpecification") accepted.technicalSpecification = candidate.suggestion;
                        if (candidate.fieldKey === "replacementFrequencyMonths" && isValidDecimalCandidate(candidate.suggestion, true)) accepted.replacementFrequencyMonths = candidate.suggestion;
                        if (candidate.fieldKey === "quantity" && isValidDecimalCandidate(candidate.suggestion, false)) accepted.quantity = candidate.suggestion;
                        if (candidate.fieldKey === "usefulLifeMonths" && isValidDecimalCandidate(candidate.suggestion, true)) accepted.usefulLifeMonths = candidate.suggestion;
                      }
                      if (Object.keys(accepted).length) update(index, accepted);
                    })}
                  </div>
                  {contractResult && (
                    <details className="allocation-result">
                      <summary>Memória de alocação mensal por posto</summary>
                      {entries.length ? entries.map(({ post, row }) => <p key={post.postId}>{post.code}: <strong>{formatCurrency(row.value)}</strong></p>) : <p>Este item não possui valor alocado.</p>}
                      <p className="field-note">Valores antes de custos indiretos, lucro e tributos. Centavos do rateio são distribuídos proporcionalmente entre os postos.</p>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}
        </div>;
      })}
      <details className="parameter-editor tax-transition-editor">
        <summary>Simulação opcional · Revisão Tributária CBS/IBS</summary>
        <div className="input-card-content">
          <p className="field-note">Simulação orientativa separada do cálculo base. A alíquota alvo e os créditos são premissas editáveis; não são parâmetros legais homologados nem determinam direito a reequilíbrio.</p>
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={taxTransitionOptions.enabled === true}
              onChange={(event) => onTaxTransitionOptionsChange({ enabled: event.target.checked })}
            />
            <span>Incluir simulação de transição CBS/IBS</span>
          </label>
          {taxTransitionOptions.enabled && (
            <>
              <p className="field-note">Regime tributário atual considerado: <strong>{taxRegimeLabel(input.taxProfile.type)}</strong>. Os ajustes ficam somente nesta sessão.</p>
              <div className="form-grid tax-fields">
                <InputField id="transition-target-rate" label="Alíquota alvo CBS/IBS (%)">
                  <input type="number" min="0" max="100" step="0.1" value={asPercent(taxTransitionOptions.targetRate ?? "0.063")} onChange={(event) => onTaxTransitionOptionsChange({ targetRate: fromPercent(event.target.value) })} />
                </InputField>
                <InputField id="transition-creditable-share" label="Insumos estimados como elegíveis (%)">
                  <input type="number" min="0" max="100" step="0.1" value={asPercent(taxTransitionOptions.creditableInputShare ?? "0")} onChange={(event) => onTaxTransitionOptionsChange({ creditableInputShare: fromPercent(event.target.value) })} />
                </InputField>
                <InputField id="transition-credit-rate" label="Crédito efetivo sobre insumos elegíveis (%)">
                  <input type="number" min="0" max="100" step="0.1" value={asPercent(taxTransitionOptions.effectiveCreditRate ?? "0")} onChange={(event) => onTaxTransitionOptionsChange({ effectiveCreditRate: fromPercent(event.target.value) })} />
                </InputField>
              </div>
              <label className="toggle-field">
                <input type="checkbox" checked={taxTransitionOptions.includeInIssBase === true} onChange={(event) => onTaxTransitionOptionsChange({ includeInIssBase: event.target.checked })} />
                <span>Incluir CBS/IBS estimado na base de cálculo do ISS</span>
              </label>
              {input.taxProfile.type === "SIMPLES_ANEXO_IV" && (
                <>
                  <label className="toggle-field">
                    <input type="checkbox" checked={taxTransitionOptions.hybridRegime === true} onChange={(event) => onTaxTransitionOptionsChange({ hybridRegime: event.target.checked })} />
                    <span>Simular opção voluntária pelo Simples híbrido</span>
                  </label>
                  {taxTransitionOptions.hybridRegime && (
                    <InputField id="transition-hybrid-retained-rate" label="Outros tributos efetivos mantidos no Simples híbrido (%)">
                      <input type="number" min="0" max="100" step="0.1" value={asPercent(taxTransitionOptions.hybridRetainedTaxRate ?? "0")} onChange={(event) => onTaxTransitionOptionsChange({ hybridRetainedTaxRate: fromPercent(event.target.value) })} />
                    </InputField>
                  )}
                </>
              )}
              <p className="field-note">O percentual elegível e o crédito efetivo são estimativas agregadas sobre o Módulo 5. Confirme itens, carga tributária e documentos fiscais do contratado.</p>
              {taxTransitionProjection && (
                <div className="allocation-result" aria-live="polite">
                  <p>Atual: <strong>{formatCurrency(taxTransitionProjection.currentMonthlyTotal)}</strong> · simulado: <strong>{formatCurrency(taxTransitionProjection.simulatedMonthlyTotal)}</strong></p>
                  <p>Variação mensal: <strong>{formatCurrency(taxTransitionProjection.monthlyDifference)}</strong>{taxTransitionProjection.monthlyChangePercent === null ? " · percentual indisponível" : ` · ${taxTransitionProjection.monthlyChangePercent}%`}</p>
                  <p>Variação anual: <strong>{formatCurrency(taxTransitionProjection.annualDifference)}</strong></p>
                </div>
              )}
              {taxTransitionError && <p className="field-error" role="alert">{taxTransitionError}</p>}
            </>
          )}
        </div>
      </details>
      <div className="panel-actions">
        <button className="button button-secondary" type="button" onClick={onBack}>← Voltar aos postos</button>
        <button className="button button-secondary" type="button" onClick={onNext}>Continuar para auditoria →</button>
      </div>
    </section>
  );
}

function asPercent(value: string | number): string {
  const percentage = Number(value) * 100;
  return Number.isFinite(percentage) ? String(percentage) : "0";
}

function fromPercent(value: string): string {
  const percentage = Number(value);
  return Number.isFinite(percentage) && percentage >= 0 ? String(percentage / 100) : "0";
}

function taxRegimeLabel(regime: CalculationInput["taxProfile"]["type"]): string {
  switch (regime) {
    case "LUCRO_PRESUMIDO": return "Lucro Presumido";
    case "LUCRO_REAL": return "Lucro Real";
    case "SIMPLES_ANEXO_IV": return "Simples Nacional · Anexo IV";
    case "DESONERADO_CPRB": return "Desoneração · CPRB";
  }
}

function InputField({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className="field"><label htmlFor={id}>{label}</label>{children}</div>;
}

function BenefitsTab({ tab, posts, daysPerMonth, contractResult, onChange, renderAiHelp, formatCurrency, references, onReferenceChange }: {
  tab: Extract<InputTab, "transport" | "food">;
  posts: CalculationInput["posts"];
  daysPerMonth: string;
  contractResult?: ContractResult;
  onChange: (postId: string, field: BenefitField, value: string) => void;
  renderAiHelp: Props["renderAiHelp"];
  formatCurrency: Props["formatCurrency"];
  references: BenefitReferenceMap;
  onReferenceChange: (postId: string, benefit: "transport" | "food", field: BenefitReferenceField, value: string) => void;
}) {
  const transporte = tab === "transport";
  if (posts.length === 0) return <p className="empty-inputs">Cadastre um posto na etapa anterior para informar os benefícios.</p>;

  return (
    <div className="posts-list">
      <p className="field-note">{transporte
        ? "Informe a tarifa por viagem e as viagens diárias previstas. O cálculo mensal considera os dias do contrato e o parâmetro demonstrativo de desconto de vale-transporte."
        : "Informe o valor mensal do benefício e a coparticipação do empregado. O custo considerado pelo motor é o benefício líquido, limitado a zero."}</p>
      {posts.map((post, index) => {
        const module = contractResult?.posts.find((resultPost) => resultPost.postId === post.id)?.contractModules?.find((entry) => entry.code === "M2.3");
        const rubric = (code: string) => module?.rubrics.find((entry) => entry.code === code)?.value;
        const category: AiFieldCategory = transporte ? "VALE_TRANSPORTE" : "VALE_ALIMENTACAO";
        const benefitKey = `${post.id}:${transporte ? "transport" : "food"}`;
        const reference = references[benefitKey] ?? { source: "", date: "" };
        const fields: AiFieldDescriptor[] = transporte
          ? [
              { key: "transportFare", label: `Posto ${post.code} · Tarifa por viagem (R$)`, value: post.benefits.transportFare, kind: "decimal" },
              { key: "transportTripsPerDay", label: `Posto ${post.code} · Viagens por dia`, value: String(post.benefits.transportTripsPerDay), kind: "decimal" },
              { key: "transportRoute", label: `Posto ${post.code} · Linha ou trajeto`, value: post.benefits.transportRoute ?? "", kind: "text" },
            ]
          : [
              { key: "foodAllowance", label: `Posto ${post.code} · Benefício mensal (R$)`, value: post.benefits.foodAllowance, kind: "decimal" },
              { key: "employeeCoparticipation", label: `Posto ${post.code} · Coparticipação (R$)`, value: post.benefits.employeeCoparticipation, kind: "decimal" },
              { key: "agreementReference", label: `Posto ${post.code} · CCT ou acordo aplicável`, value: post.benefits.agreementReference ?? "", kind: "text" },
            ];
        return (
          <article className="post-card input-card" key={post.id}>
            <div className="post-card-heading">
              <div className="post-number">{String(index + 1).padStart(2, "0")}</div>
              <div className="post-heading-title"><p className="eyebrow">POSTO {post.code}</p><h3>{post.role || "Função não informada"}</h3></div>
              <span className="draft-tag">DEMO · revisar</span>
            </div>
            <div className="input-card-content">
              {transporte ? (
                <div className="form-grid">
                  <InputField id={`${post.id}-transport-fare`} label="Tarifa por viagem (R$)">
                    <CurrencyInput id={`${post.id}-transport-fare`} value={post.benefits.transportFare} onChange={(value) => onChange(post.id, "transportFare", value)} />
                    <small className="field-hint">Tarifa de uma viagem, antes do desconto do empregado.</small>
                  </InputField>
                  <InputField id={`${post.id}-transport-trips`} label="Viagens por dia">
                    <input id={`${post.id}-transport-trips`} type="number" min="0" step="0.1" value={post.benefits.transportTripsPerDay} onChange={(event) => onChange(post.id, "transportTripsPerDay", event.target.value)} />
                    <small className="field-hint">O custo bruto mensal usa os dias trabalhados informados no contrato ({daysPerMonth} dias): viagens/dia × tarifa × dias.</small>
                  </InputField>
                  <InputField id={`${post.id}-transport-route`} label="Linha ou trajeto de referência">
                    <input id={`${post.id}-transport-route`} value={post.benefits.transportRoute ?? ""} placeholder="Ex.: linhas e trechos usuais do posto" onChange={(event) => onChange(post.id, "transportRoute", event.target.value)} />
                    <small className="field-hint">Use como referência descritiva. O cálculo atual usa uma tarifa e um total de viagens por dia.</small>
                  </InputField>
                </div>
              ) : (
                <div className="form-grid">
                  <InputField id={`${post.id}-food-allowance`} label="Vale-alimentação mensal (R$)">
                    <CurrencyInput id={`${post.id}-food-allowance`} value={post.benefits.foodAllowance} onChange={(value) => onChange(post.id, "foodAllowance", value)} />
                    <small className="field-hint">Valor mensal bruto do benefício por empregado.</small>
                  </InputField>
                  <InputField id={`${post.id}-food-coparticipation`} label="Coparticipação mensal do empregado (R$)">
                    <CurrencyInput id={`${post.id}-food-coparticipation`} value={post.benefits.employeeCoparticipation} onChange={(value) => onChange(post.id, "employeeCoparticipation", value)} />
                    <small className="field-hint">Valor descontado do benefício por empregado, conforme o cenário.</small>
                  </InputField>
                  <InputField id={`${post.id}-agreement-reference`} label="CCT, acordo ou documento aplicável">
                    <input id={`${post.id}-agreement-reference`} value={post.benefits.agreementReference ?? ""} placeholder="Ex.: identificação e vigência do documento" onChange={(event) => onChange(post.id, "agreementReference", event.target.value)} />
                    <small className="field-hint">O sistema não verifica a vigência nem interpreta o documento.</small>
                  </InputField>
                </div>
              )}
              <fieldset className="form-section">
                <legend>Referência informada pelo usuário</legend>
                <p className="field-note">Registre o documento consultado. O sistema não valida a fonte nem confirma a vigência do valor.</p>
                <div className="form-grid">
                  <InputField id={`${post.id}-${transporte ? "transport" : "food"}-source`} label={transporte ? "Fonte da tarifa" : "Fonte do benefício"}>
                    <input id={`${post.id}-${transporte ? "transport" : "food"}-source`} value={reference.source} placeholder={transporte ? "Ex.: tabela tarifária municipal" : "Ex.: CCT ou acordo coletivo"} onChange={(event) => onReferenceChange(post.id, transporte ? "transport" : "food", "source", event.target.value)} />
                    <small className="field-hint">Referência anotada para conferência; não é uma validação automática.</small>
                  </InputField>
                  <InputField id={`${post.id}-${transporte ? "transport" : "food"}-checked-on`} label="Data em que a referência foi consultada">
                    <input id={`${post.id}-${transporte ? "transport" : "food"}-checked-on`} type="date" value={reference.date} onChange={(event) => onReferenceChange(post.id, transporte ? "transport" : "food", "date", event.target.value)} />
                  </InputField>
                </div>
              </fieldset>
              <div className="allocation-result" aria-live="polite">
                <strong>{transporte ? "Memória do vale-transporte" : "Vale-alimentação líquido"}</strong>
                {transporte ? <>
                  <p>Bruto: <strong>{formatCurrency(rubric("M23_VT_GROSS") ?? "0")}</strong> · Desconto: <strong>{formatCurrency(rubric("M23_VT_DISCOUNT") ?? "0")}</strong> · Líquido: <strong>{formatCurrency(rubric("M23_VT_NET") ?? "0")}</strong></p>
                </> : <p>Valor considerado: <strong>{formatCurrency(rubric("M23_FOOD") ?? "0")}</strong></p>}
              </div>
              <section className="form-section" aria-label={`Ajuda para ${transporte ? "vale-transporte" : "vale-alimentação"} do posto ${post.code}`}>
                <h4>Ajuda para preencher este benefício</h4>
                <p className="field-note">A IA pode sugerir referências para conferência. Revise e aceite cada sugestão antes de alterar o formulário.</p>
                {renderAiHelp(category, fields, (candidates) => {
                  for (const candidate of candidates) {
                    if (!candidate.suggestion || candidate.currentValue !== fields.find((field) => field.key === candidate.fieldKey)?.value) continue;
                    if (candidate.fieldKey === "transportFare" && transporte && isValidDecimalCandidate(candidate.suggestion, false)) onChange(post.id, "transportFare", candidate.suggestion);
                    if (candidate.fieldKey === "transportTripsPerDay" && transporte && isValidDecimalCandidate(candidate.suggestion, false)) onChange(post.id, "transportTripsPerDay", candidate.suggestion);
                    if (candidate.fieldKey === "foodAllowance" && !transporte && isValidDecimalCandidate(candidate.suggestion, false)) onChange(post.id, "foodAllowance", candidate.suggestion);
                    if (candidate.fieldKey === "employeeCoparticipation" && !transporte && isValidDecimalCandidate(candidate.suggestion, false)) onChange(post.id, "employeeCoparticipation", candidate.suggestion);
                  }
                })}
              </section>
            </div>
          </article>
        );
      })}
    </div>
  );
}
