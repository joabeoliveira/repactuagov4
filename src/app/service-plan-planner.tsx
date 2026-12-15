"use client";

import { useMemo, useState } from "react";
import { calculateServicePlan } from "../../dist/src/engine/index.js";
import type { ServiceItemInput } from "../../dist/src/engine/types.js";
import { formatCurrency } from "./currency-input";
import { createDemoInput } from "./demo-input";
import { buildServiceTemplate, PCFP_TEMPLATES } from "./template-catalog";
import { createTaxProfileDrafts, updateCprbRate, updateProfileRate, updateSimplesDas, type AvailableTaxProfileType } from "./tax-profiles";

const UNITS = ["HORA_TECNICA", "M2", "CHAMADO", "UNIDADE", "KM"] as const;
const UNIT_LABELS: Record<string, string> = { HORA_TECNICA: "Hora técnica", M2: "m²", CHAMADO: "Chamado", UNIDADE: "Unidade", KM: "Km" };

function percentOf(rate: string | undefined): string {
  return String(Math.round(Number(rate ?? 0) * 10000) / 100);
}

function RateField({ label, value, onChange }: { label: string; value: string; onChange: (rate: string) => void }) {
  const [text, setText] = useState(percentOf(value));
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number" min="0" max="100" step="0.01" value={text}
        onChange={(event) => { setText(event.target.value); onChange(String(Math.max(0, Number(event.target.value)) / 100)); }}
      />
    </label>
  );
}

function newItem(index: number): ServiceItemInput {
  return { id: `sd-item-${index + 1}-${Date.now()}`, code: `SD-${String(index + 1).padStart(2, "0")}`, description: "", unit: "HORA_TECNICA", monthlyQuantity: "1", directUnitCost: "0.00" };
}

export function ServicePlanPlanner({ initialTemplateId }: { initialTemplateId?: string | null } = {}) {
  const base = useMemo(() => createDemoInput(), []);
  const serviceTemplates = useMemo(() => PCFP_TEMPLATES.filter((template) => template.regime === "SEM_DEMO" && template.status === "DISPONIVEL" && template.serviceItems?.length), []);
  const [items, setItems] = useState<ServiceItemInput[]>(() => {
    if (initialTemplateId) {
      try { return buildServiceTemplate(initialTemplateId); } catch { /* usa o item padrão */ }
    }
    return [{ id: "sd-item-1", code: "HT-01", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "120.00" }];
  });
  const [templateChoice, setTemplateChoice] = useState(initialTemplateId ?? serviceTemplates[0]?.id ?? "");
  const [templateError, setTemplateError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [durationMonths, setDurationMonths] = useState(base.contract.durationMonths);
  const [profileType, setProfileType] = useState<AvailableTaxProfileType>("LUCRO_PRESUMIDO");
  const [profiles, setProfiles] = useState(() => createTaxProfileDrafts());

  const updateItem = (index: number, patch: Partial<ServiceItemInput>) => setItems((current) => current.map((item, position) => (position === index ? { ...item, ...patch } : item)));
  const addItem = () => setItems((current) => [...current, newItem(current.length)]);
  const removeItem = (index: number) => setItems((current) => current.filter((_, position) => position !== index));

  const applyTemplate = () => {
    try {
      setItems(buildServiceTemplate(templateChoice));
      setTemplateError("");
    } catch (error) {
      setTemplateError(error instanceof Error ? error.message : "Não foi possível carregar o modelo.");
    }
  };

  async function exportXlsx() {
    setExporting(true);
    setExportError("");
    try {
      const response = await fetch("/api/export/xlsx", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ servicePlan: {
          calculationId: "sem-demo-local", referenceDate: base.referenceDate, taxProfile: profiles[profileType],
          contract: { ...base.contract, durationMonths }, parameters: base.parameters, items,
        } }),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message = payload && typeof payload === "object" && "error" in payload && typeof (payload as { error?: unknown }).error === "string"
          ? (payload as { error: string }).error
          : "Não foi possível gerar o Excel.";
        throw new Error(message);
      }
      const file = await response.blob();
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `planilhagov-sem-demo-${base.referenceDate}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Não foi possível gerar o Excel.");
    } finally {
      setExporting(false);
    }
  }

  const plan = useMemo(() => calculateServicePlan({
    calculationId: "sem-demo-local",
    referenceDate: base.referenceDate,
    taxProfile: profiles[profileType],
    contract: { ...base.contract, durationMonths },
    parameters: base.parameters,
    items,
  }), [base, profiles, profileType, durationMonths, items]);

  const m6 = plan.modules.find((module) => module.code === "M6");
  const totalPeriod = Number(plan.totalMonthly) * Math.max(1, durationMonths);

  return <main className="app-shell contract-tools-page">
    <section className="intro">
      <p className="eyebrow">REGIME SEM DEMO</p>
      <h1>Planilha por itens de serviço</h1>
      <p>Modo enxuto: cada item tem unidade, quantidade mensal e custo direto unitário. Custos indiretos, lucro e tributos (BDI) são aplicados pelo Módulo 6 com o perfil tributário escolhido. O custo direto é informado por você — o motor não compõe encargos de dedicação exclusiva.</p>
    </section>

    <section className="panel contract-tool-panel">
      <div className="panel-heading">
        <div><p className="eyebrow">DADOS DO CONTRATO</p><h2>Perfil tributário e vigência</h2></div>
        <span className="draft-tag">Simulação · não homologada</span>
      </div>
      <div className="form-grid tax-fields">
        <label className="field">
          <span>Perfil tributário</span>
          <select value={profileType} onChange={(event) => setProfileType(event.target.value as AvailableTaxProfileType)}>
            <option value="LUCRO_PRESUMIDO">Lucro presumido</option>
            <option value="LUCRO_REAL">Lucro real</option>
            <option value="SIMPLES_ANEXO_IV">Simples Nacional · Anexo IV</option>
            <option value="DESONERADO_CPRB">Desonerado · CPRB</option>
          </select>
        </label>
        {profileType === "SIMPLES_ANEXO_IV" ? (
          <RateField key={`das-${profiles.SIMPLES_ANEXO_IV.type}`} label="DAS (%)" value={(profiles.SIMPLES_ANEXO_IV as { cofins: string }).cofins} onChange={(rate) => setProfiles((current) => ({ ...current, SIMPLES_ANEXO_IV: updateSimplesDas(current.SIMPLES_ANEXO_IV, rate) }))} />
        ) : profileType === "DESONERADO_CPRB" ? (
          <>
            <RateField key="cprb" label="CPRB (%)" value={(profiles.DESONERADO_CPRB as { cprb: string }).cprb} onChange={(rate) => setProfiles((current) => ({ ...current, DESONERADO_CPRB: updateCprbRate(current.DESONERADO_CPRB, "cprb", rate) }))} />
            <RateField key="reoneration" label="Reoneração da folha · INSS (%)" value={(profiles.DESONERADO_CPRB as { reoneration: string }).reoneration} onChange={(rate) => setProfiles((current) => ({ ...current, DESONERADO_CPRB: updateCprbRate(current.DESONERADO_CPRB, "reoneration", rate) }))} />
          </>
        ) : (
          <>
            <RateField key={`pis-${profileType}`} label={profileType === "LUCRO_REAL" ? "PIS efetivo (%)" : "PIS (%)"} value={profileType === "LUCRO_REAL" ? (profiles.LUCRO_REAL as { effectivePis: string }).effectivePis : (profiles.LUCRO_PRESUMIDO as { pis: string }).pis} onChange={(rate) => setProfiles((current) => ({ ...current, [profileType]: updateProfileRate(current[profileType], "pis", rate) }))} />
            <RateField key={`cofins-${profileType}`} label={profileType === "LUCRO_REAL" ? "COFINS efetivo (%)" : "COFINS (%)"} value={profileType === "LUCRO_REAL" ? (profiles.LUCRO_REAL as { effectiveCofins: string }).effectiveCofins : (profiles.LUCRO_PRESUMIDO as { cofins: string }).cofins} onChange={(rate) => setProfiles((current) => ({ ...current, [profileType]: updateProfileRate(current[profileType], "cofins", rate) }))} />
          </>
        )}
        <label className="field">
          <span>Vigência (meses)</span>
          <input type="number" min="1" step="1" value={durationMonths} onChange={(event) => setDurationMonths(Math.max(1, Math.floor(Number(event.target.value) || 1)))} />
        </label>
      </div>
    </section>

    <section className="panel contract-tool-panel">
      <div className="panel-heading">
        <div><p className="eyebrow">ITENS DE SERVIÇO</p><h2>Composição do custo direto</h2></div>
        <button className="button button-primary" type="button" onClick={addItem}><span aria-hidden="true">＋</span> Adicionar item</button>
      </div>
      <p className="section-lead">Unidades usuais: hora técnica, m², chamado, unidade e km. Use o custo direto unitário já pesquisado (ex.: composição própria, SINAPI ou cotação).</p>
      {serviceTemplates.length > 0 && <div className="form-grid tax-fields">
        <label className="field">
          <span>Modelo</span>
          <select value={templateChoice} onChange={(event) => setTemplateChoice(event.target.value)}>
            {serviceTemplates.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}
          </select>
        </label>
        <div className="field">
          <span>&nbsp;</span>
          <button className="button button-quiet" type="button" onClick={applyTemplate}>Carregar modelo</button>
        </div>
      </div>}
      {templateError && <p className="field-error" role="alert">{templateError}</p>}
      <div className="table-scroll">
        <table>
          <thead>
            <tr><th>Item</th><th>Descrição</th><th>Unidade</th><th>Quantidade mensal</th><th>Custo direto unitário</th><th>Custo mensal</th><th /></tr>
          </thead>
          <tbody>
            {items.map((item, index) => <tr key={item.id}>
              <th><input aria-label={`Código do item ${index + 1}`} value={item.code} onChange={(event) => updateItem(index, { code: event.target.value })} /></th>
              <td><input aria-label={`Descrição do item ${index + 1}`} value={item.description} onChange={(event) => updateItem(index, { description: event.target.value })} /></td>
              <td>
                <select aria-label={`Unidade do item ${index + 1}`} value={item.unit} onChange={(event) => updateItem(index, { unit: event.target.value })}>
                  {UNITS.map((unit) => <option key={unit} value={unit}>{UNIT_LABELS[unit]}</option>)}
                </select>
              </td>
              <td><input aria-label={`Quantidade mensal do item ${index + 1}`} type="number" min="0" step="0.01" value={item.monthlyQuantity} onChange={(event) => updateItem(index, { monthlyQuantity: event.target.value })} /></td>
              <td><input aria-label={`Custo unitário do item ${index + 1}`} type="number" min="0" step="0.01" value={item.directUnitCost} onChange={(event) => updateItem(index, { directUnitCost: event.target.value })} /></td>
              <td>{plan.items[index] ? formatCurrency(plan.items[index]!.directMonthlyCost) : "—"}</td>
              <td><button className="button button-danger" type="button" onClick={() => removeItem(index)} disabled={items.length <= 1} aria-label={`Remover item ${index + 1}`}>Remover</button></td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>

    <section className="panel contract-tool-panel" aria-live="polite">
      <div className="panel-heading">
        <div><p className="eyebrow">RESULTADO</p><h2>Preço estimado pelo BDI</h2></div>
        <span className={`calculation-status ${plan.status === "INVALID" ? "status-invalid" : plan.status === "VALID_WITH_WARNINGS" ? "status-warning" : "status-valid"}`}>
          {plan.status === "INVALID" ? "Verifique dados" : plan.status === "VALID_WITH_WARNINGS" ? "Orientativo" : "Motor válido"}
        </span>
        <button className="button button-primary" type="button" onClick={() => void exportXlsx()} disabled={exporting || plan.status === "INVALID"}>
          {exporting ? "Gerando Excel…" : "Baixar Excel"}
        </button>
      </div>
      {exportError && <p className="field-error" role="alert">{exportError}</p>}
      {plan.validationErrors.length > 0 && <div className="result-messages error-messages" role="alert">
        <strong>Não foi possível calcular:</strong>
        <ul>{plan.validationErrors.map((error, index) => <li key={`${error.code}-${index}`}>{error.message}</li>)}</ul>
      </div>}
      {plan.status !== "INVALID" && <>
        <div className="tool-result-grid">
          <div><span>Custo direto mensal</span><strong>{formatCurrency(plan.directSubtotal)}</strong></div>
          <div><span>Valor mensal estimado</span><strong>{formatCurrency(plan.totalMonthly)}</strong></div>
          <div><span>Valor global · {durationMonths} meses</span><strong>{formatCurrency(totalPeriod.toFixed(2))}</strong></div>
        </div>
        {m6 && <details className="parameter-editor" open>
          <summary>Detalhar BDI (Módulo 6)</summary>
          <div className="table-scroll"><table>
            <thead><tr><th>Rubrica</th><th>Base</th><th>Taxa</th><th>Valor</th></tr></thead>
            <tbody>
              {m6.rubrics.map((rubric) => <tr key={rubric.code}>
                <th>{rubric.label}</th>
                <td>{formatCurrency(rubric.base)}</td>
                <td>{rubric.rate ? `${(Number(rubric.rate) * 100).toFixed(2)}%` : "—"}</td>
                <td>{formatCurrency(rubric.value)}</td>
              </tr>)}
            </tbody>
          </table></div>
        </details>}
      </>}
      {plan.warnings.length > 0 && <details className="result-messages warning-messages">
        <summary>{plan.warnings.length} alertas orientativos</summary>
        <ul>{plan.warnings.map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}</ul>
      </details>}
    </section>
  </main>;
}
