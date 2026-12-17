"use client";

import { useState } from "react";
import type { InputItem, PostInput } from "@/engine/types";

type Category = "UNIFORMES_EPI" | "MATERIAIS" | "EQUIPAMENTOS";
type PriceRecord = { id: string; description: string; unit: string | null; price: number; priceKind: "homologated" | "estimated"; quantity: number | null; date: string; municipality: string | null; url: string; category: Category | null };
type Reference = { title: string; url: string; date: string | null; authority: number; snippet: string; summary: string };
type Estimate = { label: string; category: Category; unit: string; suggestedPrice: string; rangeLow: string; rangeHigh: string; basis: string };
type SearchResponse = { records: PriceRecord[]; references: Reference[]; estimates: Estimate[]; procurementAvailable: boolean; estimationUnavailable: boolean; providers: string[] };

async function requestSuggestions(query: string, categories: Category[], mode: "search" | "ai_direct" = "search"): Promise<SearchResponse> {
  const response = await fetch("/api/ai/suggestions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, categories, mode }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : data.message || "Não foi possível gerar sugestões.");
  return data as SearchResponse;
}

export function AiSuggestions({ posts, onAdd, onAddMany, formatCurrency, categories, itemCategoryOverride, categoryLabel }: {
  posts: PostInput[];
  onAdd: (item: InputItem) => void;
  onAddMany?: (items: InputItem[]) => void;
  formatCurrency: (value: string) => string;
  categories: Category[];
  itemCategoryOverride?: string;
  categoryLabel: string;
}) {
  const panelSlug = categoryLabel.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const panelId = `ai-suggestions-${panelSlug}`;
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<PriceRecord[]>([]);
  const [references, setReferences] = useState<Reference[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [procurementAvailable, setProcurementAvailable] = useState(true);
  const [estimationUnavailable, setEstimationUnavailable] = useState(false);
  const [searchedWithResults, setSearchedWithResults] = useState(false);
  const [resultsCollapsed, setResultsCollapsed] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category>(categories[0] ?? "MATERIAIS");
  const [selectedPost, setSelectedPost] = useState(() => posts[0]?.id ?? "");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyMode, setBusyMode] = useState<"ai_direct" | "search" | null>(null);

  const effectivePostId = posts.some((post) => post.id === selectedPost) ? selectedPost : (posts[0]?.id ?? "");
  const activePost = posts.find((post) => post.id === effectivePostId);

  async function runQuery(targetQuery: string, mode: "search" | "ai_direct") {
    setBusy(true);
    setBusyMode(mode);
    setError("");
    setMessage("");
    setItems([]);
    setReferences([]);
    setEstimates([]);
    setProviders([]);
    setSearchedWithResults(false);
    setResultsCollapsed(false);
    try {
      const data = await requestSuggestions(targetQuery, categories, mode);
      setItems(data.records);
      setReferences(data.references);
      setEstimates(data.estimates);
      setProviders(data.providers);
      setProcurementAvailable(data.procurementAvailable);
      setEstimationUnavailable(data.estimationUnavailable);
      setSearchedWithResults(data.records.length + data.references.length + data.estimates.length > 0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível concluir a solicitação.");
    } finally {
      setBusy(false);
      setBusyMode(null);
    }
  }

  async function suggestForPost() {
    if (!activePost) return;
    const roleName = activePost.role.trim() || activePost.code;
    const autoQuery = `${categoryLabel} recomendados para o posto ${roleName} (escala ${activePost.schedule})`.slice(0, 200);
    await runQuery(autoQuery, "ai_direct");
  }

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runQuery(query, "search");
  }

  function buildEstimateItem(estimate: Estimate): InputItem {
    return {
      id: `ai-estimate-${crypto.randomUUID()}`,
      label: estimate.label,
      category: itemCategoryOverride ?? estimate.category ?? selectedCategory,
      allocation: "EMPLOYEE",
      postId: effectivePostId,
      quantity: "1",
      unitValue: estimate.suggestedPrice,
      residualValue: "0",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      priceSource: "",
      sourceDate: "",
      researchedAt: "",
      allocationReason: "Estimativa inicial sugerida por IA; confirme especificação e preço em pesquisa própria.",
      unit: estimate.unit,
    };
  }

  function addEstimate(estimate: Estimate, index?: number) {
    if (!effectivePostId) return;
    onAdd(buildEstimateItem(estimate));
    if (index !== undefined) {
      setEstimates((current) => current.filter((_, currentIndex) => currentIndex !== index));
      setMessage(`“${estimate.label}” adicionado ao posto ${activePost?.code ?? ""}.`);
    }
  }

  function addAllEstimates() {
    if (!effectivePostId || estimates.length === 0) return;
    const batch = estimates.map((estimate) => buildEstimateItem(estimate));
    if (onAddMany) {
      onAddMany(batch);
    } else {
      for (const item of batch) onAdd(item);
    }
    setEstimates([]);
    setResultsCollapsed(true);
    setMessage(`${batch.length} item(ns) sugerido(s) adicionado(s) ao posto ${activePost?.code ?? ""}. Confira unidades e preços.`);
  }

  const hasResults = items.length + references.length + estimates.length > 0;
  const hasSelectedPost = Boolean(effectivePostId);

  return (
    <section className="ai-panel" id={panelId} aria-labelledby={`${panelId}-title`}>
      <h3 id={`${panelId}-title`}>Sugestões com IA e consulta ao PNCP</h3>
      <p className="field-note">
        Escolha um posto da planilha e clique para a IA sugerir {categoryLabel} automaticamente (sem precisar digitar nada), ou abra a pesquisa manual no PNCP abaixo.
      </p>

      <div className="form-grid">
        <label className="field">Posto da planilha
          <select value={effectivePostId} onChange={(event) => setSelectedPost(event.target.value)} disabled={posts.length === 0}>
            {posts.length === 0 ? (
              <option value="">Cadastre um posto no Passo 2</option>
            ) : (
              posts.map((post) => (
                <option value={post.id} key={post.id}>
                  {post.code} · {post.role || "Sem função"}
                </option>
              ))
            )}
          </select>
        </label>
        <div className="field" style={{ justifyContent: "flex-end" }}>
          <button
            type="button"
            className="button button-primary"
            disabled={busy || !hasSelectedPost}
            onClick={() => void suggestForPost()}
          >
            {busy && busyMode === "ai_direct"
              ? "Gerando sugestões com IA..."
              : `Sugerir ${categoryLabel} com IA${activePost?.role ? ` para ${activePost.role}` : ""}`}
          </button>
        </div>
      </div>

      <details className="parameter-editor" style={{ marginTop: "12px" }}>
        <summary>
          <span>
            <strong>Pesquisar item específico no PNCP / Compras.gov.br</strong>
            <small>Opcional · digite o nome do produto para buscar preços homologados nos últimos 12 meses</small>
          </span>
          <span className="summary-action">Pesquisar</span>
        </summary>
        <form onSubmit={search} style={{ paddingBottom: "12px" }}>
          <label className="field">O que deseja pesquisar?
            <input value={query} minLength={3} maxLength={200} required onChange={(event) => setQuery(event.target.value)} placeholder="Ex.: bota de segurança com biqueira, uniforme operacional" />
          </label>
          <p className="field-note">Consulta o Compras.gov.br/PNCP e, se não houver correspondência, gera estimativa orientativa por IA. Não inclua dados pessoais ou sigilosos.</p>
          <button type="submit" className="button button-secondary" disabled={busy}>
            {busy && busyMode === "search" ? "Consultando PNCP..." : "Pesquisar registros no PNCP"}
          </button>
        </form>
      </details>

      {hasResults && resultsCollapsed && (
        <div className="ai-result-actions">
          <button type="button" className="button button-secondary" aria-expanded="false" onClick={() => setResultsCollapsed(false)}>
            Ver resultados restantes
          </button>
        </div>
      )}

      {(!resultsCollapsed || !hasResults) && (
        <>
          {providers.length > 0 && <p className="field-note">Fontes consultadas: {providers.join(" e ")}.</p>}
          {!procurementAvailable && <p className="field-note" role="status">A consulta do PNCP falhou. A estimativa da IA, se disponível, não vem de uma fonte consultada.</p>}
          {estimationUnavailable && items.length === 0 && <p className="field-note" role="status">Não foi possível gerar a estimativa orientativa. Tente novamente ou confira se a chave da OpenAI/DeepSeek está configurada.</p>}
          {!searchedWithResults && providers.length > 0 && !estimationUnavailable && <p className="field-note" role="status">Nenhum registro ou estimativa foi retornado. Tente detalhar o cargo ou o item.</p>}

          {estimates.length > 0 && (
            <div className="ai-suggestion">
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <strong>Sugestões da IA para {activePost?.role || activePost?.code} ({estimates.length})</strong>
                <button type="button" className="button button-primary" disabled={!hasSelectedPost} onClick={addAllEstimates}>
                  Adicionar todos ({estimates.length})
                </button>
              </div>
              <p className="field-note">Estimativas orientativas geradas por IA (sem fonte oficial). Confirme especificação, unidade e preço em pesquisa própria antes de concluir a planilha.</p>
              {categories.length > 1 && !itemCategoryOverride && (
                <label className="field">Categoria para adicionar
                  <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value as Category)}>
                    {categories.map((option) => <option key={option} value={option}>{option === "MATERIAIS" ? "Material de consumo" : "Equipamento e depreciação"}</option>)}
                  </select>
                </label>
              )}
              {estimates.map((estimate, index) => (
                <article key={`${estimate.category}-${estimate.label}-${index}`}>
                  <h4>{estimate.label} · {formatCurrency(estimate.suggestedPrice)}</h4>
                  <p className="field-note">Unidade: {estimate.unit} · Faixa orientativa: {formatCurrency(estimate.rangeLow)}–{formatCurrency(estimate.rangeHigh)}</p>
                  <p className="field-note">Hipótese da IA: {estimate.basis}</p>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={!hasSelectedPost}
                    onClick={() => addEstimate(estimate, index)}
                  >
                    Adicionar ao posto {activePost?.code}
                  </button>
                </article>
              ))}
            </div>
          )}

          {items.map((item, index) => (
            <div className="ai-suggestion" key={item.id || `${item.url}-${index}`}>
              <strong>{item.description}</strong> · {formatCurrency(item.price.toFixed(2))}<br />
              <span>{item.priceKind === "homologated" ? "Preço unitário homologado" : "Preço unitário estimado (consulta na fonte antes de lançar)"}{item.unit ? ` · Unidade: ${item.unit}` : " · Unidade não informada"}{item.quantity ? ` · Quantidade: ${item.quantity}` : ""}</span><br />
              <a href={item.url} target="_blank" rel="noopener noreferrer">Abrir registro no PNCP</a> · Data do resultado: {item.date.slice(0, 10)}{item.municipality ? ` · ${item.municipality}` : ""}
              {categories.length > 1 && !itemCategoryOverride && (
                <label className="field">Categoria para adicionar
                  <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value as Category)}>
                    {categories.map((option) => <option key={option} value={option}>{option === "MATERIAIS" ? "Material de consumo" : "Equipamento e depreciação"}</option>)}
                  </select>
                </label>
              )}
              <button
                type="button"
                className="button button-secondary"
                disabled={item.priceKind !== "homologated" || !hasSelectedPost}
                onClick={() => {
                  if (!hasSelectedPost) return;
                  onAdd({ id: `pncp-${crypto.randomUUID()}`, label: item.description, category: itemCategoryOverride ?? item.category ?? selectedCategory, allocation: "EMPLOYEE", postId: effectivePostId, quantity: "1", unitValue: item.price.toFixed(2), residualValue: "0", usefulLifeMonths: "12", replacementFrequencyMonths: "12", priceSource: item.url, sourceDate: item.date.slice(0, 10), researchedAt: "", allocationReason: "", ...(item.unit ? { unit: item.unit } : {}) });
                  setItems((current) => current.filter((_, currentIndex) => currentIndex !== index));
                  setResultsCollapsed(true);
                  setMessage("Item adicionado ao rascunho. Os resultados foram recolhidos; você pode reabri-los para selecionar outro item.");
                }}
              >
                {item.priceKind === "homologated" ? "Adicionar à planilha" : "Confira e cadastre manualmente"}
              </button>
            </div>
          ))}

          {references.length > 0 && (
            <div className="ai-suggestion">
              <strong>Referências para consulta manual</strong>
              <p className="field-note">Estas páginas não foram usadas para gerar o preço. Abra e confira o conteúdo diretamente.</p>
              {references.map((reference) => (
                <p key={reference.url}>
                  <a href={reference.url} target="_blank" rel="noopener noreferrer">{reference.title}</a>
                  {reference.date ? ` · Data informada pela busca: ${reference.date.slice(0, 10)}` : " · Data não identificada"}
                  {reference.snippet ? <><br /><span>{reference.snippet}</span></> : null}
                </p>
              ))}
            </div>
          )}
        </>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {message && <p className="field-note" role="status">{message}</p>}
    </section>
  );
}
