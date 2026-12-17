import assert from "node:assert/strict";
import test from "node:test";
import { CctCatalogError, parseCctCatalogInput } from "../src/server/cct-catalog";

const candidate = {
  id: "client-id-ignored",
  status: "HOMOLOGADA",
  mediatorRegistration: " ba000020/2025 ",
  laborUnionCategory: "Categoria de teste",
  employerUnion: "Sindicato de teste",
  state: "ba",
  validFrom: "2025-01-01",
  validTo: "2026-12-31",
  documentUrl: "https://example.org/documento",
  territorialScope: "Feira de Santana",
};

test("normaliza referência compartilhada e ignora id/status enviados pelo navegador", () => {
  const parsed = parseCctCatalogInput(candidate);
  assert.equal(parsed.mediatorRegistration, "BA000020/2025");
  assert.equal(parsed.state, "BA");
  assert.equal(parsed.reviewNote, "");
  assert.ok(!("id" in parsed) && !("status" in parsed));
});

test("rejeita datas inválidas, URL insegura e conteúdo excessivo", () => {
  for (const record of [
    { ...candidate, validFrom: "2025-02-30" },
    { ...candidate, validTo: "2024-12-31" },
    { ...candidate, documentUrl: "javascript:alert(1)" },
    { ...candidate, state: "XX" },
    { ...candidate, territorialScope: "a".repeat(1801) },
  ]) {
    assert.throws(() => parseCctCatalogInput(record), CctCatalogError);
  }
});
