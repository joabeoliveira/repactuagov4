/** Server-side adapter for DeepSeek's structured Search & Fetch API. */

const SEARCH_ENDPOINT = "https://api.deepseek.com/v1/tools/search";
const FETCH_ENDPOINT = "https://api.deepseek.com/v1/tools/fetch";

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_TIMEOUT_MS = 30_000;
const DEFAULT_SEARCH_RESPONSE_BYTES = 1_000_000;
const DEFAULT_FETCH_RESPONSE_BYTES = 2_000_000;
const MAX_RESPONSE_BYTES = 5_000_000;
const DEFAULT_RESULT_COUNT = 5;
const MAX_RESULT_COUNT = 10;
const MAX_TITLE_LENGTH = 500;
const MAX_URL_LENGTH = 8_192;
const MAX_CONTENT_LENGTH = 1_000_000;
const MAX_SNIPPET_LENGTH = 10_000;
const MAX_SUMMARY_LENGTH = 20_000;

export type DeepSeekSearchCandidate = {
  title: string;
  url: string;
  date: string | null;
  authority: number;
  snippet: string;
  summary: string;
};

/** Evidence retains the title, URL and publication date supplied by Search. */
export type DeepSeekEvidence = DeepSeekSearchCandidate & {
  content: string;
};

/** A literal BRL amount backed by the quoted fetched content. */
export type DeepSeekPriceCandidate = Omit<DeepSeekSearchCandidate, "date"> & {
  date: string | null;
  /** Numeric reais, parsed only from a literal `R$` amount in source content. */
  price: number;
  /** Original currency token as it appeared in the source. */
  priceText: string;
  /** Short verbatim excerpt containing `priceText`. */
  evidence: string;
  /** Returned only when the same excerpt explicitly states a unit, e.g. `por posto/mês`. */
  unit?: string;
};

export type DeepSeekSearchOptions = {
  count?: number;
  timeoutMs?: number;
  maxResponseBytes?: number;
};

export type DeepSeekSearchErrorCode =
  | "configuration"
  | "invalid_request"
  | "timeout"
  | "upstream_http"
  | "response_too_large"
  | "invalid_response";

export class DeepSeekSearchError extends Error {
  constructor(
    readonly code: DeepSeekSearchErrorCode,
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "DeepSeekSearchError";
  }
}

function assertOptions(options: DeepSeekSearchOptions): void {
  if (
    options.timeoutMs !== undefined &&
    (!Number.isInteger(options.timeoutMs) || options.timeoutMs < 1_000 || options.timeoutMs > MAX_TIMEOUT_MS)
  ) {
    throw new DeepSeekSearchError("invalid_request", `timeoutMs must be between 1000 and ${MAX_TIMEOUT_MS}.`);
  }
  if (
    options.maxResponseBytes !== undefined &&
    (!Number.isInteger(options.maxResponseBytes) || options.maxResponseBytes < 1 || options.maxResponseBytes > MAX_RESPONSE_BYTES)
  ) {
    throw new DeepSeekSearchError("invalid_request", `maxResponseBytes must be between 1 and ${MAX_RESPONSE_BYTES}.`);
  }
}

function assertCredentials(apiKey: string): void {
  if (!apiKey.trim()) {
    throw new DeepSeekSearchError("configuration", "A DeepSeek API key is required.");
  }
}

function validateHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length < 1 || value.length > MAX_URL_LENGTH) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJsonBounded(response: Response, maxBytes: number): Promise<unknown> {
  const contentLength = response.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBytes) {
    await response.body?.cancel();
    throw new DeepSeekSearchError("response_too_large", "DeepSeek response exceeded the configured size limit.");
  }

  if (!response.body) {
    throw new DeepSeekSearchError("invalid_response", "DeepSeek returned an empty response.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new DeepSeekSearchError("response_too_large", "DeepSeek response exceeded the configured size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new DeepSeekSearchError("invalid_response", "DeepSeek returned malformed JSON.");
  }
}

function toCandidate(value: unknown): DeepSeekSearchCandidate | null {
  if (!isRecord(value)) return null;
  const { title, url, date, authority, snippet, summary } = value;
  if (
    typeof title !== "string" || !title.trim() || title.length > MAX_TITLE_LENGTH ||
    !validateHttpsUrl(url) ||
    !(date === null || (
      typeof date === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(date) &&
      Number.isFinite(Date.parse(date)) && Date.parse(date) <= Date.now()
    )) ||
    !Number.isInteger(authority) || (authority as number) < -1 || (authority as number) > 4 ||
    typeof snippet !== "string" || snippet.length > MAX_SNIPPET_LENGTH ||
    typeof summary !== "string" || summary.length > MAX_SUMMARY_LENGTH
  ) return null;

  return { title, url, date, authority: authority as number, snippet, summary };
}

function parseCandidates(payload: unknown): DeepSeekSearchCandidate[] {
  if (!isRecord(payload) || !Array.isArray(payload.results)) {
    throw new DeepSeekSearchError("invalid_response", "DeepSeek search response did not include a results array.");
  }
  const candidates: DeepSeekSearchCandidate[] = [];
  const seen = new Set<string>();
  for (const result of payload.results) {
    const candidate = toCandidate(result);
    if (!candidate || seen.has(candidate.url)) continue;
    seen.add(candidate.url);
    candidates.push(candidate);
  }
  return candidates;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

async function postJson(
  endpoint: string,
  body: Record<string, unknown>,
  apiKey: string,
  fetcher: typeof fetch,
  timeoutMs: number,
  maxResponseBytes: number,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw new DeepSeekSearchError("timeout", "DeepSeek request timed out.");
    }
    throw new DeepSeekSearchError("upstream_http", "Could not reach the DeepSeek API.");
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new DeepSeekSearchError("upstream_http", `DeepSeek API returned HTTP ${response.status}.`, response.status);
  }
  return readJsonBounded(response, maxResponseBytes);
}

/** Search returns only validated, structured source candidates. */
export async function searchDeepSeek(
  query: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
  options: DeepSeekSearchOptions = {},
): Promise<DeepSeekSearchCandidate[]> {
  assertCredentials(apiKey);
  assertOptions(options);
  if (typeof query !== "string" || !query.trim() || [...query].length > 128) {
    throw new DeepSeekSearchError("invalid_request", "query must contain between 1 and 128 non-whitespace characters.");
  }
  const count = options.count ?? DEFAULT_RESULT_COUNT;
  if (!Number.isInteger(count) || count < 1 || count > MAX_RESULT_COUNT) {
    throw new DeepSeekSearchError("invalid_request", `count must be between 1 and ${MAX_RESULT_COUNT}.`);
  }

  const payload = await postJson(
    SEARCH_ENDPOINT,
    { query, count, need_content: false },
    apiKey,
    fetcher,
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    options.maxResponseBytes ?? DEFAULT_SEARCH_RESPONSE_BYTES,
  );
  return parseCandidates(payload).slice(0, count);
}

/** Search, then fetch only the exact HTTPS URLs returned by that search. */
export async function searchAndFetchDeepSeek(
  query: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
  options: DeepSeekSearchOptions = {},
): Promise<DeepSeekEvidence[]> {
  assertCredentials(apiKey);
  assertOptions(options);
  const candidates = await searchDeepSeek(query, apiKey, fetcher, options);
  const evidence: DeepSeekEvidence[] = [];
  for (const candidate of candidates) {
    // Candidate URLs are validated by the search parser; this endpoint only receives those URLs.
    let payload: unknown;
    try {
      payload = await postJson(
        FETCH_ENDPOINT,
        { url: candidate.url },
        apiKey,
        fetcher,
        options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        options.maxResponseBytes ?? DEFAULT_FETCH_RESPONSE_BYTES,
      );
    } catch (error) {
      // A page-level 404 or timeout should not discard other usable sources.
      if (error instanceof DeepSeekSearchError && (error.httpStatus === 404 || error.code === "timeout")) continue;
      throw error;
    }
    if (!isRecord(payload) || typeof payload.content !== "string" || typeof payload.title !== "string") {
      throw new DeepSeekSearchError("invalid_response", "DeepSeek fetch response did not include title and content.");
    }
    if (payload.content.length > MAX_CONTENT_LENGTH) {
      throw new DeepSeekSearchError("response_too_large", "Fetched source content exceeded the configured size limit.");
    }
    evidence.push({
      ...candidate,
      // Keep the search record's citation metadata. Fetch title is intentionally not substituted.
      content: payload.content,
    });
  }
  return evidence;
}

const BRL_LITERAL_PATTERN = /(?<![\p{L}\p{N}])R\$\s*((?:\d{1,3}(?:\.\d{3})+|\d{1,12})(?:,\d{2})?)(?![\d,]|\.\d)/giu;
const EXPLICIT_UNIT_PATTERN = /^\s*(?:[,;:—–-]\s*)?por\s+((?:posto|unidade|m[eê]s|hora|dia|di[aá]ria|semana|quil[oô]metro|km|kg|litro)(?:\s*\/\s*(?:m[eê]s|hora|dia|unidade))?)(?![\p{L}])/iu;

function excerptAround(text: string, start: number, end: number): string {
  const beforeStart = Math.max(0, start - 100);
  const afterEnd = Math.min(text.length, end + 100);
  const before = text.slice(beforeStart, start);
  const after = text.slice(end, afterEnd);
  const leadingBoundary = beforeStart === 0 ? "" : "…";
  const trailingBoundary = afterEnd === text.length ? "" : "…";
  return `${leadingBoundary}${before}${text.slice(start, end)}${after}${trailingBoundary}`.trim();
}

/** Extract literal Brazilian-real amounts; no model interpretation or price completion is performed. */
export function extractDeepSeekPriceCandidates(evidence: DeepSeekEvidence[]): DeepSeekPriceCandidate[] {
  const candidates: DeepSeekPriceCandidate[] = [];
  for (const source of evidence) {
    BRL_LITERAL_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = BRL_LITERAL_PATTERN.exec(source.content)) !== null) {
      const amountText = match[1];
      if (!amountText) continue;
      const integerPart = amountText.split(",")[0]?.replaceAll(".", "");
      if (!integerPart || integerPart.length > 12) continue;
      const price = Number(`${integerPart}${amountText.includes(",") ? `.${amountText.split(",")[1]}` : ""}`);
      if (!Number.isFinite(price)) continue;

      const start = match.index;
      const end = start + match[0].length;
      const excerpt = excerptAround(source.content, start, end);
      // Unit is exposed only when it is explicitly present near this amount.
      const unitMatch = EXPLICIT_UNIT_PATTERN.exec(source.content.slice(end, Math.min(source.content.length, end + 40)));
      candidates.push({
        title: source.title,
        url: source.url,
        date: source.date,
        authority: source.authority,
        snippet: source.snippet,
        summary: source.summary,
        price,
        priceText: match[0],
        evidence: excerpt,
        ...(unitMatch?.[1] ? { unit: unitMatch[1] } : {}),
      });
    }
  }
  return candidates;
}

/** Keep extracted values only when source evidence includes the requested item terms. */
export function filterDeepSeekPriceCandidates(query: string, candidates: DeepSeekPriceCandidate[]): DeepSeekPriceCandidate[] {
  const stopWords = new Set([
    "para", "com", "por", "das", "dos", "uma", "uns", "nas", "nos", "que", "equipe",
    "preco", "unitario", "brasil", "valor", "cotacao", "compra", "publico", "publica",
    "estimado", "estimada", "referencia", "referencias",
  ]);
  const terms = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !stopWords.has(word));
  if (terms.length === 0) return [];
  const minimumMatches = Math.min(2, terms.length);
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const excerpt = candidate.evidence.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const relevant = terms.filter((term) => excerpt.includes(term)).length >= minimumMatches;
    const validPrice = Number.isFinite(candidate.price) && candidate.price > 0 && candidate.price <= 999_999_999.99;
    const key = `${candidate.url}\n${candidate.priceText}`;
    if (!relevant || !validPrice || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 10);
}

/** Search & Fetch fallback for callers that have no PNCP candidates. */
export async function searchDeepSeekPriceCandidates(
  query: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
  options: DeepSeekSearchOptions = {},
): Promise<DeepSeekPriceCandidate[]> {
  const sources = await searchAndFetchDeepSeek(query, apiKey, fetcher, options);
  return extractDeepSeekPriceCandidates(sources);
}
