export type Suggestion = {
  label: string;
  category: "UNIFORMES_EPI" | "MATERIAIS" | "EQUIPAMENTOS";
  price: string;
  source: string;
  sourceDate: string;
};

type Provider = { name: string; key?: string; model: string; url: string; kind: "responses" | "gemini" | "deepseek"; timeoutMs: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function extractTextAndCitations(data: unknown, kind: Provider["kind"]) {
  if (!isRecord(data)) throw new Error("Resposta inesperada do provedor.");
  const blocks = kind === "gemini" ? data.steps : data.output;
  if (!Array.isArray(blocks)) throw new Error("Resposta sem conteúdo.");
  const texts: string[] = [];
  const citations = new Set<string>();
  for (const block of blocks) {
    if (!isRecord(block)) continue;
    const contents = block.content;
    if (!Array.isArray(contents)) continue;
    for (const content of contents) {
      if (!isRecord(content) || (content.type !== "output_text" && content.type !== "text")) continue;
      if (typeof content.text === "string") texts.push(content.text);
      if (Array.isArray(content.annotations)) {
        for (const annotation of content.annotations) {
          if (!isRecord(annotation) || annotation.type !== "url_citation") continue;
          if (typeof annotation.url === "string") citations.add(annotation.url);
          if (isRecord(annotation.url_citation) && typeof annotation.url_citation.url === "string") citations.add(annotation.url_citation.url);
        }
      }
    }
    if (Array.isArray(block.annotations)) {
      for (const annotation of block.annotations) {
        if (!isRecord(annotation) || annotation.type !== "url_citation") continue;
        if (typeof annotation.url === "string") citations.add(annotation.url);
        if (isRecord(annotation.url_citation) && typeof annotation.url_citation.url === "string") citations.add(annotation.url_citation.url);
      }
    }
  }
  return { text: texts.join("\n"), citations };
}

export function parseSuggestions(data: unknown, kind: Provider["kind"]): Suggestion[] {
  return parseSuggestionsWithDiagnostics(data, kind).suggestions;
}

type ParseDiagnostics = { total: number; citationCount: number; rejected: Partial<Record<"invalid_item" | "invalid_label" | "invalid_category" | "invalid_price" | "uncited_source" | "invalid_date" | "invalid_source_url" | "future_date", number>> };

function normalizePrice(value: unknown): string | null {
  if (typeof value === "string") return /^\d{1,9}\.\d{2}$/.test(value) && Number(value) > 0 ? value : null;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 999999999.99) return null;
  const cents = Math.round(value * 100);
  if (Math.abs(value * 100 - cents) > 1e-7) return null;
  return (cents / 100).toFixed(2);
}

function parseSuggestionsWithDiagnostics(data: unknown, kind: Provider["kind"]): { suggestions: Suggestion[]; diagnostics: ParseDiagnostics } {
  const { text, citations } = extractTextAndCitations(data, kind);
  const clean = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const result: unknown = JSON.parse(clean);
  if (!Array.isArray(result) || result.length > 10) throw new Error("Formato de sugestões inválido.");
  const suggestions: Suggestion[] = [];
  const rejected: ParseDiagnostics["rejected"] = {};
  const reject = (reason: keyof NonNullable<ParseDiagnostics["rejected"]>) => { rejected[reason] = (rejected[reason] ?? 0) + 1; };
  for (const item of result) {
    if (!isRecord(item)) { reject("invalid_item"); continue; }
    if (typeof item.label !== "string" || item.label.length < 2 || item.label.length > 160) { reject("invalid_label"); continue; }
    if (item.category !== "UNIFORMES_EPI" && item.category !== "MATERIAIS" && item.category !== "EQUIPAMENTOS") { reject("invalid_category"); continue; }
    const price = normalizePrice(item.price);
    if (!price) { reject("invalid_price"); continue; }
    if (typeof item.source !== "string" || !citations.has(item.source)) { reject("uncited_source"); continue; }
    if (typeof item.sourceDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.sourceDate)) { reject("invalid_date"); continue; }
    try {
      const url = new URL(item.source);
      const date = new Date(`${item.sourceDate}T00:00:00Z`);
      if (url.protocol !== "https:" || url.username || url.password) { reject("invalid_source_url"); continue; }
      if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== item.sourceDate) { reject("invalid_date"); continue; }
      if (date.getTime() > Date.now()) { reject("future_date"); continue; }
    } catch {
      reject("invalid_source_url");
      continue;
    }
    suggestions.push({ label: item.label, category: item.category, price, source: item.source, sourceDate: item.sourceDate });
  }
  return { suggestions, diagnostics: { total: result.length, citationCount: citations.size, rejected } };
}

export async function research(query: string, fetcher: typeof fetch = fetch, allowedCategories?: Suggestion["category"][]) {
  const providers: Provider[] = [
    { name: "OpenAI", key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL ?? "gpt-6-luna", url: "https://api.openai.com/v1/responses", kind: "responses", timeoutMs: 30000 },
    { name: "DeepSeek", key: process.env.DEEPSEEK_API_KEY, model: process.env.DEEPSEEK_MODEL ?? "deepseek-flash", url: "https://api.deepseek.com/responses", kind: "deepseek", timeoutMs: 90000 },
  ];
  const prompt = `Pesquise itens e preços para: ${query}. Use a ferramenta de busca da web. Priorize compras públicas brasileiras, aceitando outras fontes públicas. Apenas preços em reais com fonte acessível e data da fonte conhecida. Não invente itens, preços, datas nem links. Responda somente um array JSON, no máximo 10 objetos com label, category (UNIFORMES_EPI, MATERIAIS ou EQUIPAMENTOS), price (string decimal exata com ponto e 2 casas), sourceCitation (link Markdown explícito para a fonte, no formato [nome da fonte](URL)), source (a URL HTTPS que deve ser exatamente igual à URL do link Markdown em sourceCitation) e sourceDate (data da fonte AAAA-MM-DD). Inclua o link de cada item no campo sourceCitation e repita exatamente a URL desse link no campo source. Só inclua um item se a resposta do provedor trouxer uma anotação formal url_citation para a mesma URL. Não trate um resultado da ferramenta de busca ou uma URL escrita pelo modelo como citação formal. Se não encontrar fontes com anotação e data explícitas, retorne [].`;
  let configured = false;
  for (const provider of providers) {
    if (!provider.key) continue;
    configured = true;
    try {
      const tools = provider.kind === "gemini" ? [{ type: "google_search" }] :
        [{ type: provider.kind === "deepseek" ? "deepseek_web_search" : "web_search" }];
      const response = await fetcher(provider.url, {
        method: "POST",
        headers: provider.kind === "gemini"
          ? { "content-type": "application/json", "x-goog-api-key": provider.key, "Api-Revision": "2026-05-20" }
          : { "content-type": "application/json", authorization: `Bearer ${provider.key}` },
        body: JSON.stringify({ model: provider.model, tools, ...(provider.kind === "responses" ? { tool_choice: "required", max_output_tokens: 1400 } : {}), input: prompt }),
        signal: AbortSignal.timeout(provider.timeoutMs),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const parsed = parseSuggestionsWithDiagnostics(await response.json(), provider.kind);
      const suggestions = allowedCategories?.length
        ? parsed.suggestions.filter((suggestion) => allowedCategories.includes(suggestion.category))
        : parsed.suggestions;
      if (suggestions.length) return { provider: provider.name, suggestions };
      console.warn(`${provider.name}: nenhuma sugestão com citação e data válida.`, JSON.stringify(parsed.diagnostics));
    } catch (error) {
      console.warn(`${provider.name}: pesquisa indisponível.`, error instanceof Error ? error.message : "erro desconhecido");
    }
  }
  throw new Error(configured ? "Nenhum provedor retornou sugestões com fontes e datas verificáveis. Tente novamente." : "Nenhuma chave de IA foi configurada no servidor.");
}
