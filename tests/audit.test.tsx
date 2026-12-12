import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { AuditPanel } from "../src/app/audit-panel";
import { createDemoInput } from "../src/app/demo-input";
import type { CalculationResult, Warning } from "../src/engine/types";

const warning: Warning = { code: "PARAMETER_NOT_HOMOLOGATED", severity: "WARNING", message: "Parâmetro INSS não está homologado." };
const key = JSON.stringify([warning.code, warning.severity, "", warning.message]);
const result: CalculationResult = {
  calculationId: "test", engineVersion: "test", parameterSnapshotId: "test",
  status: "VALID_WITH_WARNINGS", contracts: [], warnings: [warning, warning],
  validationErrors: [], calculationTrace: [],
};
const input = createDemoInput();
const render = (overrides: Partial<Parameters<typeof AuditPanel>[0]> = {}) => renderToStaticMarkup(
  <AuditPanel input={input} result={result} notes={{}} onNoteChange={() => {}} onGoToStep={() => {}} {...overrides} />,
);

test("agrupa alertas idênticos e identifica observação que precisa de revisão", () => {
  const html = render({ notes: { [key]: { warning, text: "Revisar cálculo", scenario: "outro cenário" } } });
  assert.match(html, /2 ocorrências/);
  assert.match(html, /Revisar cálculo/);
  assert.match(html, /Revisão pendente/);
  assert.match(html, /O cenário mudou desde a última edição/);
});

test("cálculo inválido não é apresentado como conferência aprovada", () => {
  const html = render({ result: { ...result, status: "INVALID", warnings: [], validationErrors: [{ code: "ERROR", message: "Corrija os dados." }] } });
  assert.match(html, /Corrija os dados/);
  assert.match(html, /verificações podem não ter sido executadas/);
  assert.doesNotMatch(html, /Nenhum alerta foi emitido nas verificações implementadas/);
});

test("mantém justificativas de alertas ausentes para consulta", () => {
  const html = render({
    result: { ...result, status: "VALID", warnings: [] },
    notes: { [key]: { warning, text: "Motivo anterior", scenario: JSON.stringify(input) } },
  });
  assert.match(html, /Justificativas de alertas ausentes do resultado/);
  assert.match(html, /Motivo anterior/);
  assert.match(html, /não significa aprovação ou conformidade/);
});
