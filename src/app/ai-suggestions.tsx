"use client";

import { useState } from "react";
import type { InputItem, PostInput } from "@/engine/types";
import type { Suggestion } from "@/server/research";
import { useAccess } from "./access-shell";

async function requestSuggestions(query: string, categories: Suggestion["category"][]) {
  const response = await fetch("/api/ai/suggestions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, categories }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : data.message || "Não foi possível pesquisar sugestões.");
  return data as { suggestions: Suggestion[]; provider: string };
}

export function AiSuggestions({ posts, onAdd, formatCurrency, categories, itemCategoryOverride, categoryLabel }: {
  posts: PostInput[];
  onAdd: (item: InputItem) => void;
  formatCurrency: (value: string) => string;
  categories: Suggestion["category"][];
  itemCategoryOverride?: string;
  categoryLabel: string;
}) {
  const panelSlug = categoryLabel.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const panelId = `ai-suggestions-${panelSlug}`;
  const { user, loading, openAccount } = useAccess();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [provider, setProvider] = useState("");
  const [selectedPost, setSelectedPost] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage(""); setItems([]); setProvider("");
    try {
      const data = await requestSuggestions(query, categories);
      setItems(data.suggestions); setProvider(data.provider);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível concluir a pesquisa.");
    } finally { setBusy(false); }
  }

  return (
    <section className="ai-panel" id={panelId} aria-labelledby={`${panelId}-title`}>
      <h3 id={`${panelId}-title`}>Pesquisa de preços com IA</h3>
      <p className="field-note">Pesquise preços de {categoryLabel}. Consulte as fontes e confirme preços, datas, unidade e adequação antes de usar. As sugestões não substituem pesquisa de preços ou análise técnica.</p>
      {loading ? <p className="field-note" role="status">Verificando o acesso à pesquisa...</p> : !user ? (
        <div className="ai-access-prompt">
          <p>A pesquisa com IA exige uma conta autorizada. A planilha continua disponível nesta sessão.</p>
          <button className="button button-secondary" type="button" onClick={openAccount}>Entrar para pesquisar</button>
        </div>
      ) : (
        <>
          <form onSubmit={search}>
            <label className="field">O que deseja pesquisar?
              <input value={query} minLength={3} maxLength={200} required onChange={(event) => setQuery(event.target.value)} placeholder="Ex.: uniformes para equipe de limpeza" />
            </label>
            <p className="field-note">O texto será enviado aos provedores de IA e busca. Não inclua dados pessoais, sigilosos ou credenciais. A consulta pode gerar custos e conta no limite diário, mesmo em caso de falha.</p>
            <button type="submit" className="button button-secondary" disabled={busy}>{busy ? "Pesquisando..." : "Pesquisar sugestões"}</button>
          </form>
          {provider && <p className="field-note">Pesquisa por {provider}. Preços e datas precisam ser conferidos diretamente nas fontes.</p>}
          {items.length > 0 && <label className="field">Posto vinculado às sugestões
            <select value={selectedPost} onChange={(event) => setSelectedPost(event.target.value)}>
              <option value="">Selecione um posto</option>
              {posts.map((post) => <option value={post.id} key={post.id}>{post.code} · {post.role || "Sem função"}</option>)}
            </select>
          </label>}
          {items.map((item, index) => <div className="ai-suggestion" key={`${item.source}-${index}`}>
            <strong>{item.label}</strong> · {formatCurrency(item.price)}<br />
            <a href={item.source} target="_blank" rel="noopener noreferrer">Abrir fonte</a> · Data informada pela IA: {item.sourceDate}
            <button type="button" className="button button-secondary" disabled={!posts.some((post) => post.id === selectedPost)} onClick={() => {
              if (!posts.some((post) => post.id === selectedPost)) return;
              onAdd({ id: `ia-${crypto.randomUUID()}`, label: item.label, category: itemCategoryOverride ?? item.category, allocation: "EMPLOYEE", postId: selectedPost, quantity: "1", unitValue: item.price, residualValue: "0", usefulLifeMonths: "12", priceSource: item.source, sourceDate: item.sourceDate, researchedAt: "", allocationReason: "" });
              setItems((current) => current.filter((_, currentIndex) => currentIndex !== index));
              setMessage("Item adicionado. Revise quantidade, vida útil, fonte e data da pesquisa.");
            }}>Adicionar à planilha</button>
          </div>)}
          {items.length > 0 && !posts.some((post) => post.id === selectedPost) && <p className="field-note">Selecione o posto antes de adicionar uma sugestão.</p>}
        </>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {message && <p className="field-note" role="status">{message}</p>}
    </section>
  );
}
