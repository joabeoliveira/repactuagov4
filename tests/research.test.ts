import test from "node:test";
import assert from "node:assert/strict";
import { parseSuggestions, research } from "../src/server/research";

const source = "https://example.test/compra";
const item = { label: "Luvas", category: "UNIFORMES_EPI", price: "12.34", source, sourceDate: "2025-01-01" };
const result = (items: unknown, annotations: unknown[] = [{ type: "url_citation", url: source }]) => ({
  output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(items), annotations }] }],
});

test("aceita apenas itens com citação, data e preço válidos", () => {
  assert.deepEqual(parseSuggestions(result([item]), "responses"), [item]);
  assert.deepEqual(parseSuggestions(result([item], []), "responses"), []);
  assert.deepEqual(parseSuggestions(result([{ ...item, price: "-1.00" }, { ...item, sourceDate: "2025-02-31" }]), "responses"), []);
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

test("usa Gemini quando os demais falham e não inventa resultados sem citação", async () => {
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.DEEPSEEK_API_KEY = "test-key";
  process.env.GEMINI_API_KEY = "test-key";
  let calls = 0;
  try {
    const fetcher: typeof fetch = async () => {
      calls++;
      if (calls < 3) return new Response("", { status: 503 });
      return Response.json({ steps: [{ type: "model_output", content: [{
        type: "text", text: JSON.stringify([item]), annotations: [{ type: "url_citation", url: source }],
      }] }] });
    };
    assert.equal((await research("uniformes", fetcher)).provider, "Gemini");
    assert.equal(calls, 3);
  } finally {
    for (const key of ["OPENAI_API_KEY", "DEEPSEEK_API_KEY", "GEMINI_API_KEY"]) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
});
