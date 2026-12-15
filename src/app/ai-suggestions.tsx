"use client";

import { useState } from "react";
import type { InputItem, PostInput } from "@/engine/types";

type Category = "UNIFORMES_EPI" | "MATERIAIS" | "EQUIPAMENTOS";
type PriceRecord = { id: string; description: string; unit: string | null; price: number; priceKind: "homologated" | "estimated"; quantity: number | null; date: string; municipality: string | null; url: string; category: Category | null };
type Reference = { title: string; url: string; date: string | null; authority: number; snippet: string; summary: string };
type Estimate = { label: string; category: Category; unit: string; suggestedPrice: string; rangeLow: string; rangeHigh: string; basis: string };
type SearchResponse = { records: PriceRecord[]; references: Reference[]; estimates: Estimate[]; procurementAvailable: boolean; estimationUnavailable: boolean; providers: string[] };

async function requestSuggestions(query: string, categories: Category[]): Promise<SearchResponse> {
  const response = await fetch("/api/ai/suggestions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, categories }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : data.message || "Não foi possível pesquisar sugestões.");
  return data as SearchResponse;
}

export function AiSuggestions({ posts, onAdd, formatCurrency, categories, itemCategoryOverride, categoryLabel }: {
  posts: PostInput[];
  onAdd: (item: InputItem) => void;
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
  const [selectedPost, setSelectedPost] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage(""); setItems([]); setReferences([]); setEstimates([]); setProviders([]); setSearchedWithResults(false); setResultsCollapsed(false);
    try {
      const data = await requestSuggestions(query, categories);
      setItems(data.records); setReferences(data.references); setEstimates(data.estimates); setProviders(data.providers);
      setProcurementAvailable(data.procurementAvailable); setEstimationUnavailable(data.estimationUnavailable);
      setSearchedWithResults(data.records.length + data.references.length + data.estimates.length > 0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível concluir a pesquisa.");
    } finally { setBusy(false); }
  }

  const needsPost = items.length > 0 || estimates.length > 0;
  const hasResults = items.length + references.length + estimates.length > 0;
  const hasSelectedPost = posts.some((post) => post.id === selectedPost);

  return (
    <section className="ai-panel" id={panelId} aria-labelledby={`${panelId}-title`}>
      <h3 id={`${panelId}-title`}>Consulta a preços de compras públicas</h3>
      <p className="field-note">Pesquisa disponível sem login. Consulte registros do PNCP para {categoryLabel}. Se não houver correspondência, a IA pode sugerir estimativas iniciais com base no conhecimento geral do modelo. Elas podem estar desatualizadas ou erradas; aprofunde a pesquisa antes de usar.</p>
          <form onSubmit={search}>
            <label className="field">O que deseja pesquisar?
              <input value={query} minLength={3} maxLength={200} required onChange={(event) => setQuery(event.target.value)} placeholder="Ex.: uniformes para equipe de limpeza" />
            </label>
            <p className="field-note">A consulta vai ao Compras.gov.br e, se configurada, à DeepSeek. Limite de 100 consultas por dia nesta rede. Não inclua dados pessoais, sigilosos ou credenciais.</p>
            <button type="submit" className="button button-secondary" disabled={busy}>{busy ? "Consultando..." : "Pesquisar registros"}</button>
          </form>
          {hasResults && resultsCollapsed && <div className="ai-result-actions">
            <button type="button" className="button button-secondary" aria-expanded="false" onClick={() => setResultsCollapsed(false)}>Ver resultados restantes</button>
          </div>}
          {(!resultsCollapsed || !hasResults) && <>
          {providers.length > 0 && <p className="field-note">Fontes consultadas: {providers.join(" e ")}. Janela do PNCP: últimos 12 meses.</p>}
          {!procurementAvailable && <p className="field-note" role="status">A consulta do PNCP falhou. A estimativa da IA, se disponível, não vem de uma fonte consultada.</p>}
          {estimationUnavailable && items.length === 0 && <p className="field-note" role="status">Não foi possível gerar a estimativa orientativa. Tente novamente ou confira se a DeepSeek está configurada.</p>}
          {!searchedWithResults && providers.length > 0 && !estimationUnavailable && <p className="field-note" role="status">Nenhum registro ou estimativa foi retornado. Tente descrever o item com mais detalhe.</p>}
          {needsPost && <label className="field">Posto vinculado às sugestões
            <select value={selectedPost} onChange={(event) => setSelectedPost(event.target.value)}>
              <option value="">Selecione um posto</option>
              {posts.map((post) => <option value={post.id} key={post.id}>{post.code} · {post.role || "Sem função"}</option>)}
            </select>
          </label>}
          {estimates.length > 0 && <div className="ai-suggestion">
            <strong>Estimativas iniciais geradas pela IA</strong>
            <p className="field-note">Não são cotações, valores atuais verificados nem fontes de preço. O valor sugerido é um ponto de partida dentro da faixa estimada pelo modelo. Confirme item, especificação, unidade e preço em uma pesquisa própria.</p>
            {categories.length > 1 && !itemCategoryOverride && <label className="field">Categoria para adicionar
              <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value as Category)}>
                {categories.map((option) => <option key={option} value={option}>{option === "MATERIAIS" ? "Material de consumo" : "Equipamento e depreciação"}</option>)}
              </select>
            </label>}
            {estimates.map((estimate, index) => <article key={`${estimate.category}-${estimate.label}-${index}`}>
              <h4>{estimate.label} · {formatCurrency(estimate.suggestedPrice)}</h4>
              <p className="field-note">Unidade: {estimate.unit} · Faixa orientativa: {formatCurrency(estimate.rangeLow)}–{formatCurrency(estimate.rangeHigh)}</p>
              <p className="field-note">Hipótese da IA: {estimate.basis}</p>
              <p className="field-note">Sem fonte ou data de preço. Ao adicionar, a planilha continuará indicando que a fonte precisa ser pesquisada.</p>
              <button type="button" className="button button-secondary" disabled={!hasSelectedPost} onClick={() => {
                if (!hasSelectedPost) return;
                onAdd({ id: `ai-estimate-${crypto.randomUUID()}`, label: estimate.label, category: itemCategoryOverride ?? estimate.category ?? selectedCategory, allocation: "EMPLOYEE", postId: selectedPost, quantity: "1", unitValue: estimate.suggestedPrice, residualValue: "0", usefulLifeMonths: "12", replacementFrequencyMonths: "12", priceSource: "", sourceDate: "", researchedAt: "", allocationReason: "", unit: estimate.unit });
                setEstimates((current) => current.filter((_, currentIndex) => currentIndex !== index));
                setResultsCollapsed(true);
                setMessage("Estimativa adicionada ao rascunho. Os resultados foram recolhidos; você pode reabri-los para selecionar outro item.");
              }}>Adicionar estimativa para revisar</button>
            </article>)}
          </div>}
          {items.map((item, index) => <div className="ai-suggestion" key={item.id || `${item.url}-${index}`}>
            <strong>{item.description}</strong> · {formatCurrency(item.price.toFixed(2))}<br />
            <span>{item.priceKind === "homologated" ? "Preço unitário homologado" : "Preço unitário estimado (consulta na fonte antes de lançar)"}{item.unit ? ` · Unidade: ${item.unit}` : " · Unidade não informada"}{item.quantity ? ` · Quantidade: ${item.quantity}` : ""}</span><br />
            <a href={item.url} target="_blank" rel="noopener noreferrer">Abrir registro no PNCP</a> · Data do resultado: {item.date.slice(0, 10)}{item.municipality ? ` · ${item.municipality}` : ""}
            {categories.length > 1 && !itemCategoryOverride && <label className="field">Categoria para adicionar
              <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value as Category)}>
                {categories.map((option) => <option key={option} value={option}>{option === "MATERIAIS" ? "Material de consumo" : "Equipamento e depreciação"}</option>)}
              </select>
            </label>}
            <button type="button" className="button button-secondary" disabled={item.priceKind !== "homologated" || !hasSelectedPost} onClick={() => {
              if (!hasSelectedPost) return;
              onAdd({ id: `pncp-${crypto.randomUUID()}`, label: item.description, category: itemCategoryOverride ?? item.category ?? selectedCategory, allocation: "EMPLOYEE", postId: selectedPost, quantity: "1", unitValue: item.price.toFixed(2), residualValue: "0", usefulLifeMonths: "12", replacementFrequencyMonths: "12", priceSource: item.url, sourceDate: item.date.slice(0, 10), researchedAt: "", allocationReason: "", ...(item.unit ? { unit: item.unit } : {}) });
              setItems((current) => current.filter((_, currentIndex) => currentIndex !== index));
              setResultsCollapsed(true);
              setMessage("Item adicionado ao rascunho. Os resultados foram recolhidos; você pode reabri-los para selecionar outro item.");
            }}>{item.priceKind === "homologated" ? "Adicionar à planilha" : "Confira e cadastre manualmente"}</button>
          </div>)}
          {references.length > 0 && <div className="ai-suggestion"><strong>Referências para consulta manual</strong><p className="field-note">Estas páginas não foram usadas para gerar o preço. Abra e confira o conteúdo diretamente.</p>
            {references.map((reference) => <p key={reference.url}><a href={reference.url} target="_blank" rel="noopener noreferrer">{reference.title}</a>{reference.date ? ` · Data informada pela busca: ${reference.date.slice(0, 10)}` : " · Data não identificada"}{reference.snippet ? <><br /><span>{reference.snippet}</span></> : null}</p>)}
          </div>}
          {needsPost && !hasSelectedPost && <p className="field-note">Selecione o posto antes de adicionar uma sugestão.</p>}
          </>}
      {error && <p className="field-error" role="alert">{error}</p>}
      {message && <p className="field-note" role="status">{message}</p>}
    </section>
  );
}
