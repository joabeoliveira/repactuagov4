import assert from "node:assert/strict";
import test from "node:test";
import {
  DeepSeekSearchError,
  extractDeepSeekPriceCandidates,
  filterDeepSeekPriceCandidates,
  searchAndFetchDeepSeek,
  searchDeepSeekPriceCandidates,
  searchDeepSeek,
} from "../src/server/deepseek-search.js";

const KEY = "test-key";
const candidate = {
  title: "Norma oficial",
  url: "https://example.gov.br/documento",
  date: "2026-04-03T12:00:00Z",
  authority: 4,
  snippet: "Resumo curto",
  summary: "Resumo detalhado",
};

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

test("searchAndFetchDeepSeek fetches only search URLs and preserves source citation metadata", async () => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push({ url, body });
    if (url.endsWith("/search")) {
      assert.equal(body.need_content, false);
      return jsonResponse({ results: [candidate] });
    }
    return jsonResponse({ title: "Changed fetch title", content: "Evidence markdown" });
  };

  const evidence = await searchAndFetchDeepSeek("CCT limpeza Feira de Santana", KEY, fetcher);
  assert.equal(calls.length, 2);
  assert.equal(calls[1]?.url, "https://api.deepseek.com/v1/tools/fetch");
  assert.deepEqual(calls[1]?.body, { url: candidate.url });
  assert.equal(evidence[0]?.title, candidate.title);
  assert.equal(evidence[0]?.url, candidate.url);
  assert.equal(evidence[0]?.date, candidate.date);
  assert.equal(evidence[0]?.authority, 4);
  assert.equal(evidence[0]?.content, "Evidence markdown");
});

test("search keeps unknown dates unknown and rejects unsafe URLs from candidates", async () => {
  const fetcher: typeof fetch = async () => jsonResponse({
    results: [
      { ...candidate, date: null },
      { ...candidate, url: "https://example.gov.br/future", date: "2099-04-03T12:00:00Z" },
      { ...candidate, url: "https://example.gov.br/not-rfc3339", date: "2026-04-03" },
      { ...candidate, url: "http://example.gov.br/insecure" },
      { ...candidate, url: "https://user:secret@example.gov.br/credential" },
    ],
  });
  const results = await searchDeepSeek("query", KEY, fetcher);
  assert.equal(results.length, 1);
  assert.equal(results[0]?.date, null);
});

test("search validates count and query without making a request", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => {
    called = true;
    return jsonResponse({ results: [] });
  };
  await assert.rejects(searchDeepSeek(" ", KEY, fetcher), DeepSeekSearchError);
  await assert.rejects(searchDeepSeek("query", KEY, fetcher, { count: 11 }), DeepSeekSearchError);
  assert.equal(called, false);
});

test("search maps HTTP and response-size failures to bounded errors", async () => {
  const httpFetcher: typeof fetch = async () => new Response(null, { status: 503 });
  await assert.rejects(searchDeepSeek("query", KEY, httpFetcher), (error: unknown) =>
    error instanceof DeepSeekSearchError && error.code === "upstream_http");

  const largeFetcher: typeof fetch = async () => new Response(JSON.stringify({ results: [] }));
  await assert.rejects(searchDeepSeek("query", KEY, largeFetcher, { maxResponseBytes: 5 }), (error: unknown) =>
    error instanceof DeepSeekSearchError && error.code === "response_too_large");
});

test("fetch failure does not leak upstream response details", async () => {
  let callNumber = 0;
  const fetcher: typeof fetch = async () => {
    callNumber += 1;
    if (callNumber === 1) return jsonResponse({ results: [candidate] });
    return new Response("private upstream detail", { status: 429 });
  };
  await assert.rejects(searchAndFetchDeepSeek("query", KEY, fetcher), (error: unknown) =>
    error instanceof DeepSeekSearchError && error.code === "upstream_http" && !error.message.includes("private"));
});

test("continues with later sources when one fetched page is unavailable (404)", async () => {
  let fetchCalls = 0;
  const second = { ...candidate, url: "https://example.gov.br/available" };
  const fetcher: typeof fetch = async (input) => {
    fetchCalls += 1;
    if (String(input).endsWith("/search")) return jsonResponse({ results: [candidate, second] });
    if (fetchCalls === 2) return new Response(null, { status: 404 });
    return jsonResponse({ title: "Available page", content: "R$ 25,00 por unidade" });
  };
  const evidence = await searchAndFetchDeepSeek("query", KEY, fetcher);
  assert.equal(fetchCalls, 3);
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0]?.url, second.url);
});

test("price extraction returns only literal BRL amounts with source metadata and excerpt", () => {
  const sources = [{
    ...candidate,
    date: null,
    content: "Diária estimada: R$ 1.234,56 por posto/mês. " +
      "Referência interna 2026-04-03, código 123456, 20% e US$ 42; R$ 12.34 não é formato BRL válido.",
  }];
  const prices = extractDeepSeekPriceCandidates(sources);
  assert.equal(prices.length, 1);
  assert.equal(prices[0]?.price, 1234.56);
  assert.equal(prices[0]?.priceText, "R$ 1.234,56");
  assert.equal(prices[0]?.unit, "posto/mês");
  assert.ok(prices[0]?.evidence.includes("R$ 1.234,56"));
  assert.equal(prices[0]?.url, candidate.url);
  assert.equal(prices[0]?.title, candidate.title);
  assert.equal(prices[0]?.date, null);
});

test("price extraction ignores numbers without R$ and malformed or oversized currency strings", () => {
  const prices = extractDeepSeekPriceCandidates([{
    ...candidate,
    content: "2026-04-03; 1234,56; 20%; US$ 80; R$ 12,345; R$ 12.34; R$ 1234567890123.",
  }]);
  assert.deepEqual(prices, []);
});

test("fallback relevance ignores generic price terms and requires item terms in the literal excerpt", () => {
  const sources = [{
    ...candidate,
    date: null,
    content: "Relatório de cotação. Valor Unitário: R$ 131,16 por unidade. Item de fiscalização.",
  }];
  const extracted = extractDeepSeekPriceCandidates(sources);
  assert.equal(extracted.length, 1);
  assert.deepEqual(filterDeepSeekPriceCandidates("kit de fiscalização preço unitário Brasil", extracted), []);

  const matching = extractDeepSeekPriceCandidates([{
    ...candidate,
    date: null,
    content: "Kit de fiscalização com capacete de segurança: R$ 150,00 por unidade.",
  }]);
  assert.equal(filterDeepSeekPriceCandidates("capacete de segurança preço por unidade", matching).length, 1);
});

test("DeepSeek price search composes search/fetch and does not infer a unit", async () => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push({ url, body });
    if (url.endsWith("/search")) return jsonResponse({ results: [{ ...candidate, date: null }] });
    return jsonResponse({ title: "Fetched title", content: "Preço publicado: R$ 890,00." });
  };
  const prices = await searchDeepSeekPriceCandidates("query", KEY, fetcher);
  assert.equal(calls.length, 2);
  assert.equal(prices.length, 1);
  assert.equal(prices[0]?.price, 890);
  assert.equal(prices[0]?.unit, undefined);
  assert.equal(prices[0]?.date, null);
  assert.equal(prices[0]?.title, candidate.title);
  assert.equal(prices[0]?.url, candidate.url);
});
