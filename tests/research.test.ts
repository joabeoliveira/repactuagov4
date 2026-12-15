import test from "node:test";
import assert from "node:assert/strict";
import { parseSuggestions, research } from "../src/server/research";
import { assistFields } from "../src/server/field-assistance";
import { anonymousAiClientKey } from "../src/server/anonymous-ai-quota";
import { ANONYMOUS_AI_DAILY_LIMIT } from "../src/server/ai-constants";

const source = "https://example.test/compra";
const item = { label: "Luvas", category: "UNIFORMES_EPI", price: "12.34", source, sourceDate: "2025-01-01" };
const result = (items: unknown, annotations: unknown[] = [{ type: "url_citation", url: source }]) => ({
  output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(items), annotations }] }],
});

test("aceita apenas itens com citação, data e preço válidos", () => {
  assert.deepEqual(parseSuggestions(result([item]), "responses"), [item]);
  assert.deepEqual(parseSuggestions(result([item], []), "responses"), []);
  assert.deepEqual(parseSuggestions(result([{ ...item, price: "-1.00" }, { ...item, sourceDate: "2025-02-31" }]), "responses"), []);
  assert.deepEqual(parseSuggestions(result([{ ...item, price: 12.34 }]), "responses"), [{ ...item, price: "12.34" }]);
  assert.deepEqual(parseSuggestions(result([{ ...item, price: 12.345 }]), "responses"), []);
});

test("reconhece citações aninhadas do DeepSeek e não confunde resultados com citações", () => {
  const nested = {
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify([item]) }],
      annotations: [{ type: "url_citation", url_citation: { url: source } }] }],
  };
  const searchSource = {
    output: [
      { type: "web_search_call", action: { sources: [{ url: source }] } },
      { type: "message", content: [{ type: "output_text", text: JSON.stringify([item]) }] },
    ],
  };
  assert.deepEqual(parseSuggestions(nested, "deepseek"), [item]);
  assert.deepEqual(parseSuggestions(searchSource, "deepseek"), []);
});

test("tenta DeepSeek quando OpenAI falha e preserva as fontes", async () => {
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.DEEPSEEK_API_KEY = "test-key";
  delete process.env.GEMINI_API_KEY;
  const calls: string[] = [];
  try {
    const fetcher: typeof fetch = async (input) => {
      calls.push(String(input));
      return calls.length === 1 ? new Response("", { status: 503 }) : Response.json(result([item]));
    };
    const found = await research("uniformes", fetcher);
    assert.equal(found.provider, "DeepSeek");
    assert.deepEqual(found.suggestions, [item]);
    assert.equal(calls.length, 2);
  } finally {
    for (const key of ["OPENAI_API_KEY", "DEEPSEEK_API_KEY", "GEMINI_API_KEY"]) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
});

test("mantém Gemini desativado mesmo quando a chave está presente", async () => {
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.DEEPSEEK_API_KEY = "test-key";
  process.env.GEMINI_API_KEY = "test-key";
  const calls: string[] = [];
  try {
    const fetcher: typeof fetch = async (url) => {
      calls.push(String(url));
      return new Response("", { status: 503 });
    };
    await assert.rejects(research("uniformes", fetcher));
    assert.deepEqual(calls, ["https://api.openai.com/v1/responses", "https://api.deepseek.com/responses"]);
  } finally {
    for (const key of ["OPENAI_API_KEY", "DEEPSEEK_API_KEY", "GEMINI_API_KEY"]) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
});

test("avança para o próximo provedor quando a resposta anterior não tem fonte válida", async () => {
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.DEEPSEEK_API_KEY = "test-key";
  delete process.env.GEMINI_API_KEY;
  const calls: Array<{ url: string; body: { model: string; input: string; tools: Array<{ type: string }>; tool_choice?: string } }> = [];
  try {
    const fetcher: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return calls.length === 1 ? Response.json(result([item], [])) : Response.json(result([item]));
    };
    const found = await research("uniformes", fetcher);
    assert.equal(found.provider, "DeepSeek");
    assert.equal(calls[0]?.url, "https://api.openai.com/v1/responses");
    assert.equal(calls[1]?.url, "https://api.deepseek.com/responses");
    assert.equal(calls[0]?.body.tools[0]?.type, "web_search");
    assert.equal(calls[1]?.body.tools[0]?.type, "deepseek_web_search");
    assert.equal(calls[0]?.body.tool_choice, "required");
    assert.equal(calls[1]?.body.tool_choice, undefined);
    assert.match(calls[0]?.body.input ?? "", /sourceCitation.*\[nome da fonte\]\(URL\)/);
    assert.match(calls[0]?.body.input ?? "", /source.*exatamente igual à URL do link Markdown em sourceCitation/);
    assert.match(calls[0]?.body.input ?? "", /anotação formal url_citation/);
  } finally {
    for (const key of ["OPENAI_API_KEY", "DEEPSEEK_API_KEY", "GEMINI_API_KEY"]) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
});

test("assistência converte quantidades numéricas em texto e preserva campos de orientação sem valor inventado", async () => {
  const saved = { openai: process.env.OPENAI_API_KEY, deepseek: process.env.DEEPSEEK_API_KEY };
  process.env.OPENAI_API_KEY = "test-key";
  delete process.env.DEEPSEEK_API_KEY;
  try {
    const response = {
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify([
        { fieldKey: "quantity", suggestion: 2, guidance: "Estimativa inicial; confira a necessidade do posto." },
        { fieldKey: "certificateNumber", suggestion: "CA-12345", guidance: "Consulte o CA do produto selecionado." },
      ]) }] }],
    };
    const result = await assistFields("EPIS", [
      { key: "quantity", label: "Quantidade", currentValue: "1" },
      { key: "certificateNumber", label: "Certificado de Aprovação", currentValue: "" },
    ], {}, async () => Response.json(response));
    assert.equal(result.suggestions.find((candidate) => candidate.fieldKey === "quantity")?.suggestion, "2");
    assert.equal(result.suggestions.find((candidate) => candidate.fieldKey === "certificateNumber")?.suggestion, null);
  } finally {
    if (saved.openai === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = saved.openai;
    if (saved.deepseek === undefined) delete process.env.DEEPSEEK_API_KEY; else process.env.DEEPSEEK_API_KEY = saved.deepseek;
  }
});

test("assistência aceita JSON encapsulado e tenta o provedor seguinte após saída inutilizável", async () => {
  const saved = { openai: process.env.OPENAI_API_KEY, deepseek: process.env.DEEPSEEK_API_KEY };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.DEEPSEEK_API_KEY = "test-key";
  try {
    let call = 0;
    const result = await assistFields("UNIFORMES", [
      { key: "quantity", label: "Quantidade", currentValue: "1" },
    ], {}, async () => {
      call++;
      return call === 1
        ? Response.json({ output: [{ type: "message", content: [{ type: "output_text", text: "não é JSON" }] }] })
        : Response.json({ output: [{ type: "message", content: [{ type: "output_text", text: "```json\n{\"suggestions\":[{\"fieldKey\":\"quantity\",\"suggestion\":\"2\",\"guidance\":\"Estimativa inicial; confira a necessidade.\"}]}\n```" }] }] });
    });
    assert.equal(result.provider, "DeepSeek");
    assert.equal(result.suggestions[0]?.suggestion, "2");
    assert.equal(call, 2);
  } finally {
    if (saved.openai === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = saved.openai;
    if (saved.deepseek === undefined) delete process.env.DEEPSEEK_API_KEY; else process.env.DEEPSEEK_API_KEY = saved.deepseek;
  }
});

test("anonimiza o endereço para uma cota persistente diária de 100 consultas", () => {
  assert.equal(ANONYMOUS_AI_DAILY_LIMIT, 100);
  const key = anonymousAiClientKey(new Request("https://app.example/api", { headers: { "x-forwarded-for": "192.0.2.5" } }));
  const sameAddress = anonymousAiClientKey(new Request("https://app.example/api", { headers: { "x-forwarded-for": "192.0.2.5, 10.0.0.1" } }));
  const otherAddress = anonymousAiClientKey(new Request("https://app.example/api", { headers: { "x-forwarded-for": "192.0.2.6" } }));
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.equal(key, sameAddress);
  assert.notEqual(key, otherAddress);
  assert.notEqual(key, "192.0.2.5");
});
