import assert from "node:assert/strict";
import test from "node:test";
import { estimatePrices } from "../src/server/price-estimates.js";

const originalKey = process.env.DEEPSEEK_API_KEY;
const categories = ["MATERIAIS"] as const;
const suggestions = { suggestions: [{ label: "Detergente neutro 5 L", category: "MATERIAIS", unit: "galão", suggestedPrice: "24.50", rangeLow: "18.00", rangeHigh: "32.00", basis: "Estimativa varia conforme concentração e embalagem." }] };
function response(content: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content) } }] }), { status: 200, ...init });
}

test("generates provisional estimates in JSON mode without web search", async () => {
  process.env.DEEPSEEK_API_KEY = "test-secret";
  let requestBody: Record<string, unknown> | undefined;
  const result = await estimatePrices("detergente neutro", [...categories], async (input, init) => {
    assert.equal(String(input), "https://api.deepseek.com/chat/completions");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test-secret");
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return response(suggestions);
  });
  assert.deepEqual(result[0], suggestions.suggestions[0]);
  assert.deepEqual(requestBody?.response_format, { type: "json_object" });
  assert.equal(requestBody?.stream, false);
  assert.equal("tools" in (requestBody ?? {}), false);
  assert.equal(JSON.stringify(requestBody).includes("test-secret"), false);
});

test("rejects out-of-range, unrequested-category, and invalid estimates", async () => {
  process.env.DEEPSEEK_API_KEY = "test-secret";
  await assert.rejects(estimatePrices("item de limpeza", [...categories], async () => response({ suggestions: [
    { ...suggestions.suggestions[0], suggestedPrice: "40.00" },
    { ...suggestions.suggestions[0], category: "EQUIPAMENTOS" },
  ] })), /estimativas utilizáveis/i);
});

test("fails safely for provider errors, malformed output, and oversized response", async () => {
  process.env.DEEPSEEK_API_KEY = "test-secret";
  await assert.rejects(estimatePrices("detergente", [...categories], async () => new Response("", { status: 503 })), /HTTP 503/);
  await assert.rejects(estimatePrices("detergente", [...categories], async () => response("not-json")), /formato inválido/i);
  await assert.rejects(estimatePrices("detergente", [...categories], async () => new Response("", { headers: { "content-length": "300000" } })), /limite permitido/i);
});

test("requires API key and validates query and requested categories", async () => {
  delete process.env.DEEPSEEK_API_KEY;
  await assert.rejects(estimatePrices("detergente", [...categories], async () => { throw new Error("must not call"); }), /não está configurada/i);
  process.env.DEEPSEEK_API_KEY = "test-secret";
  await assert.rejects(estimatePrices("x", [...categories], async () => { throw new Error("must not call"); }), /consulta deve/i);
  await assert.rejects(estimatePrices("detergente", [], async () => { throw new Error("must not call"); }), /categorias.*inválidas/i);
});

test.after(() => {
  if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY;
  else process.env.DEEPSEEK_API_KEY = originalKey;
});
