import assert from "node:assert/strict";
import test from "node:test";
import { readJsonBody } from "../src/server/request-json";

test("lê JSON UTF-8 abaixo do limite e preserva caracteres brasileiros", async () => {
  const request = new Request("https://app.example/api", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ query: "Blusa polo branca" }),
  });
  const result = await readJsonBody(request, 100);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.value, { query: "Blusa polo branca" });
});

test("rejeita corpo maior que o limite mesmo sem Content-Length", async () => {
  const request = new Request("https://app.example/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "x".repeat(50) }),
  });
  const result = await readJsonBody(request, 20);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.response.status, 413);
});

test("rejeita tipo de conteúdo incorreto e JSON malformado", async () => {
  const wrongType = await readJsonBody(new Request("https://app.example/api", { method: "POST", body: "{}" }), 10);
  assert.equal(wrongType.ok, false);
  if (!wrongType.ok) assert.equal(wrongType.response.status, 415);

  const malformed = await readJsonBody(new Request("https://app.example/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{oops",
  }), 10);
  assert.equal(malformed.ok, false);
  if (!malformed.ok) assert.equal(malformed.response.status, 400);
});
