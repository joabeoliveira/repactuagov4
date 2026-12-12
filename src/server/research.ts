export type Suggestion = {
  label: string;
  category: "UNIFORMES_EPI" | "MATERIAIS" | "EQUIPAMENTOS";
  price: string;
  source: string;
  sourceDate: string;
};

type Provider = { name: string; key?: string; model: string; url: string; kind: "responses" | "gemini" | "deepseek" };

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
          if (isRecord(annotation) && annotation.type === "url_citation" && typeof annotation.url === "string") citations.add(annotation.url);
        }
      }
    }
  }
  return { text: texts.join("\n"), citations };
}

export function parseSuggestions(data: unknown, kind: Provider["kind"]): Suggestion[] {
  const { text, citations } = extractTextAndCitations(data, kind);
  const clean = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const result: unknown = JSON.parse(clean);
  if (!Array.isArray(result) || result.length > 10) throw new Error("Formato de sugestões inválido.");
  const suggestions: Suggestion[] = [];
  for (const item of result) {
    if (!isRecord(item) || typeof item.label !== "string" || item.label.length < 2 || item.label.length > 160 ||
      (item.category !== "UNIFORMES_EPI" && item.category !== "MATERIAIS" && item.category !== "EQUIPAMENTOS") ||
      typeof item.price !== "string" || !/^\d{1,9}\.\d{2}$/.test(item.price) || Number(item.price) <= 0 ||
      typeof item.source !== "string" || !citations.has(item.source) || typeof item.sourceDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(item.sourceDate)) continue;
    try {
      const url = new URL(item.source);
      const date = new Date(`${item.sourceDate}T00:00:00Z`);
      if (url.protocol !== "https:" || url.username || url.password || Number.isNaN(date.valueOf()) ||
        date.toISOString().slice(0, 10) !== item.sourceDate || date.getTime() > Date.now()) continue;
    } catch {
      continue;
    }
    suggestions.push({ label: item.label, category: item.category, price: item.price, source: item.source, sourceDate: item.sourceDate });
  }
  return suggestions;
}

export async function research(query: string, fetcher: typeof fetch = fetch) {
  const providers: Provider[] = [
    { name: "OpenAI", key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL ?? "gpt-6.3-astra", url: "https://api.openai.com/v1/responses", kind: "responses" },
    { name: "DeepSeek", key: process.env.DEEPSEEK_API_KEY, model: process.env.DEEPSEEK_MODEL ?? "deepseek-flash", url: "https://api.deepseek.com/responses", kind: "deepseek" },
    { name: "Gemini", key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL ?? "gemini-4-hydrogen", url: "https://generativelanguage.googleapis.com/v1beta/interactions", kind: "gemini" },
  ];
  const prompt = `Pesquise itens e preços para: ${query}. Priorize compras públicas brasileiras, aceitando outras fontes públicas. Apenas preços em reais com fonte acessível e data da fonte conhecida. Não invente itens, preços, datas nem links. Responda somente um array JSON, no máximo 10 objetos com label, category (UNIFORMES_EPI, MATERIAIS ou EQUIPAMENTOS), price (string decimal exata com ponto e 2 casas), source (URL HTTPS citada na resposta) e sourceDate (data da fonte AAAA-MM-DD). Se não encontrar fontes, retorne [].`;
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
        body: JSON.stringify({ model: provider.model, tools, input: prompt }),
        signal: AbortSignal.timeout(60000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const suggestions = parseSuggestions(await response.json(), provider.kind);
      if (suggestions.length) return { provider: provider.name, suggestions };
      console.warn(`${provider.name}: nenhuma sugestão com citação e data válida.`);
    } catch (error) {
      console.warn(`${provider.name}: pesquisa indisponível.`, error instanceof Error ? error.message : "erro desconhecido");
    }
  }
  throw new Error(configured ? "Nenhum provedor retornou sugestões com fontes e datas verificáveis. Tente novamente." : "Nenhuma chave de IA foi configurada no servidor.");
}
