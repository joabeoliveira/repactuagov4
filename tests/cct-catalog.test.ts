import assert from "node:assert/strict";
import test from "node:test";
import { CCT_CANDIDATES } from "../src/app/cct-library-panel";
import { createDemoInput } from "../src/app/demo-input";
import { createTaxProfileDrafts } from "../src/app/tax-profiles";
import { isPlanSnapshot } from "../src/app/plan-snapshot";

test("oferece candidatas do Mediador como pendentes, com vigência e fonte registradas", () => {
  assert.deepEqual(CCT_CANDIDATES.map((record) => record.mediatorRegistration), ["BA000020/2025", "TO000012/2026", "TO000036/2026"]);
  assert.ok(CCT_CANDIDATES.every((record) => record.status === "PENDENTE_CONFERENCIA" && record.documentUrl.startsWith("https://mediador.trabalho.gov.br/")));
  assert.equal(CCT_CANDIDATES.find((record) => record.state === "BA")?.validTo, "2026-12-31");
  assert.equal(CCT_CANDIDATES.find((record) => record.state === "TO")?.validTo, "2027-12-31");
  assert.equal(CCT_CANDIDATES.find((record) => record.state === "TO")?.employerUnion, "SINDICATO DAS EMPRESAS DE ASSEIO, CONSERVAÇÃO, LIMPEZA URBANA E TERCEIRIZAÇÃO DE MÃO-DE-OBRA DO ESTADO DO TOCANTINS - SEAC-TO");
  assert.match(CCT_CANDIDATES.find((record) => record.state === "TO")?.reviewNote ?? "", /exceto limpeza pública e urbana/);
  const urbanCleaning = CCT_CANDIDATES.find((record) => record.mediatorRegistration === "TO000036/2026");
  assert.equal(urbanCleaning?.validFrom, "2026-01-01");
  assert.equal(urbanCleaning?.validTo, "2027-12-31");
  assert.match(urbanCleaning?.reviewNote ?? "", /exceto limpeza ambiental/);
  assert.match(CCT_CANDIDATES.find((record) => record.state === "BA")?.reviewNote ?? "", /Feira de Santana entre 17 municípios/);
});

test("preserva escopo e alerta de conferência das CCTs no snapshot", () => {
  const snapshot = {
    schemaVersion: 1,
    engineVersion: "test",
    input: createDemoInput(),
    taxProfileDrafts: createTaxProfileDrafts(),
    manuallyAdjustedCoverage: [],
    activeStep: 1,
    expandedModules: [],
    auditNotes: {},
    benefitReferences: {},
    cctRecords: CCT_CANDIDATES,
  };
  assert.equal(isPlanSnapshot(snapshot), true);
  const legacySnapshot = { ...snapshot, taxProfileDrafts: {
    LUCRO_PRESUMIDO: snapshot.taxProfileDrafts.LUCRO_PRESUMIDO,
    LUCRO_REAL: snapshot.taxProfileDrafts.LUCRO_REAL,
  } };
  assert.equal(isPlanSnapshot(legacySnapshot), true);
});
