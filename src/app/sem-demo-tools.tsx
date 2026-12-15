"use client";

import type { SemDemoCalculationInput, SemDemoCalculationResult, SemDemoServiceItemInput } from "@/engine/types";
import { CurrencyInput } from "./currency-input";

type Props = {
  input: SemDemoCalculationInput;
  result: SemDemoCalculationResult;
  onInputChange: (patch: Partial<Pick<SemDemoCalculationInput, "referenceDate" | "durationMonths">>) => void;
  onItemsChange: (items: SemDemoServiceItemInput[]) => void;
  formatCurrency: (value: string) => string;
  exporting: boolean;
  exportError: string;
  onExport: () => void;
};

export function SemDemoTools({ input, result, onInputChange, onItemsChange, formatCurrency, exporting, exportError, onExport }: Props) {
  function updateItem(index: number, patch: Partial<SemDemoServiceItemInput>) {
    onItemsChange(input.items.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  function addItem() {
    onItemsChange([...input.items, {
      id: `servico-${input.items.length + 1}-${Date.now()}`,
      description: "",
      unit: "",
      monthlyQuantity: "0",
      unitPrice: "0",
      priceSource: "",
    }]);
  }

  function removeItem(index: number) {
    const item = input.items[index];
    if (!item || !window.confirm(`Remover o item “${item.description || "sem descrição"}” desta sessão?`)) return;
    onItemsChange(input.items.filter((_, itemIndex) => itemIndex !== index));
  }

  return (
    <main className="app-shell contract-tools-page" aria-labelledby="sem-demo-heading">
      <section className="intro">
        <p className="eyebrow">PCFP · SERVIÇOS</p>
        <h1 id="sem-demo-heading">Composição sem dedicação exclusiva</h1>
        <p>Informe os itens de serviço, unidades, quantidades e preços mensais para obter uma soma direta orientativa.</p>
      </section>

      <div className="notice" role="note">
        <span className="notice-icon" aria-hidden="true">i</span>
        <p><strong>Composição parcial nesta sessão.</strong> O modo Sem DEMO soma apenas quantidade mensal × preço unitário informado. Não calcula mão de obra, BDI, encargos ou tributos e não grava estes itens no PlanSnapshot. Não há valores homologados.</p>
      </div>

      <section className="panel contract-tool-panel" aria-labelledby="sem-demo-period-heading">
        <div className="panel-heading"><div><p className="eyebrow">PERÍODO DA ESTIMATIVA</p><h2 id="sem-demo-period-heading">Referência do cenário</h2></div><span className="draft-tag">Sem dedicação exclusiva</span></div>
        <div className="form-grid">
          <label className="field"><span>Data de referência</span><input type="date" value={input.referenceDate} onChange={(event) => onInputChange({ referenceDate: event.target.value })} /></label>
          <label className="field"><span>Vigência estimada (meses)</span><input type="number" min="1" step="1" value={input.durationMonths} onChange={(event) => onInputChange({ durationMonths: Math.max(1, Math.floor(Number(event.target.value) || 1)) })} /></label>
        </div>
      </section>

      <section className="panel contract-tool-panel" aria-labelledby="sem-demo-items-heading">
        <div className="panel-heading"><div><p className="eyebrow">ITENS DE SERVIÇO</p><h2 id="sem-demo-items-heading">Composição informada</h2></div><span className="draft-tag">{input.items.length} item(ns)</span></div>
        {input.items.length === 0 ? <p className="empty-state">Nenhum item foi informado. Adicione um item para iniciar a estimativa.</p> : input.items.map((item, index) => (
          <fieldset className="form-section" key={item.id}>
            <legend>Item {index + 1}</legend>
            <div className="form-grid">
              <label className="field"><span>Descrição do serviço</span><input value={item.description} onChange={(event) => updateItem(index, { description: event.target.value })} /></label>
              <label className="field"><span>Unidade de medição</span><input value={item.unit} onChange={(event) => updateItem(index, { unit: event.target.value })} placeholder="Ex.: posto, m², atendimento" /></label>
              <label className="field"><span>Quantidade mensal</span><input type="number" min="0" step="0.01" value={item.monthlyQuantity} onChange={(event) => updateItem(index, { monthlyQuantity: event.target.value })} /></label>
              <label className="field"><span>Preço unitário (R$)</span><CurrencyInput id={`sem-demo-price-${index}`} value={String(item.unitPrice)} onChange={(value) => updateItem(index, { unitPrice: value })} /></label>
              <label className="field"><span>Fonte do preço (opcional)</span><input value={item.priceSource ?? ""} onChange={(event) => updateItem(index, { priceSource: event.target.value })} /></label>
            </div>
            <div className="panel-actions"><button className="button button-quiet" type="button" onClick={() => removeItem(index)}>Remover item</button></div>
          </fieldset>
        ))}
        <div className="panel-actions"><button className="button button-secondary" type="button" onClick={addItem}>Adicionar item de serviço</button></div>
      </section>

      <section className="panel contract-tool-panel" aria-labelledby="sem-demo-result-heading" aria-live="polite">
        <div className="panel-heading"><div><p className="eyebrow">RESULTADO ORIENTATIVO</p><h2 id="sem-demo-result-heading">Resumo da composição parcial</h2></div><span className="draft-tag">{result.status === "INVALID" ? "Revise os itens" : "Sem BDI ou tributos"}</span></div>
        <div className="tool-result-grid">
          <div><span>Total mensal direto</span><strong>{result.status === "INVALID" ? "—" : formatCurrency(result.directMonthlyTotal)}</strong></div>
          <div><span>Total do período · {input.durationMonths} meses</span><strong>{result.status === "INVALID" ? "—" : formatCurrency(result.contractTotal)}</strong></div>
        </div>
        {input.items.length > 0 && result.validationErrors.length > 0 && <div className="field-error" role="alert"><ul>{result.validationErrors.map((error, index) => <li key={`${error.code}-${index}`}>{error.message}</li>)}</ul></div>}
        {result.items.length > 0 && <div className="table-scroll"><table><thead><tr><th>Item</th><th>Unidade</th><th>Quantidade mensal</th><th>Preço unitário</th><th>Custo mensal direto</th></tr></thead><tbody>{result.items.map((item) => <tr key={item.id}><th>{item.description}</th><td>{item.unit}</td><td>{item.monthlyQuantity}</td><td>{formatCurrency(item.unitPrice)}</td><td>{formatCurrency(item.directMonthlyCost)}</td></tr>)}</tbody></table></div>}
        {result.warnings.length > 0 && <details className="result-messages warning-messages"><summary>{result.warnings.length} aviso(s) sobre o escopo ou as fontes</summary><ul>{result.warnings.map((warning, index) => <li key={`${warning.code}-${warning.entityId ?? index}`}>{warning.message}</li>)}</ul></details>}
        <div className="summary-export"><button className="button button-primary" type="button" onClick={onExport} disabled={exporting || result.status === "INVALID"}>{exporting ? "Gerando Excel…" : "Baixar composição XLSX"}</button><small>Planilha própria da composição parcial, sem BDI ou tributos</small>{exportError && <p className="field-error" role="alert">{exportError}</p>}</div>
      </section>
    </main>
  );
}
