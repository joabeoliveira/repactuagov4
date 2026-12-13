import test from "node:test";
import assert from "node:assert/strict";
import { buildExportWorkbookModel } from "../src/server/export-model";
import { calculate } from "../src/engine/index";
import { createDemoInput } from "../src/app/demo-input";

test("exportação detalha módulos e rubricas em uma aba para cada posto", () => {
  const input = createDemoInput();
  const result = calculate(input);
  assert.notEqual(result.status, "INVALID");

  const model = buildExportWorkbookModel(input, result);
  const postIndex = model.sheets.findIndex((sheet) => sheet.name === "Posto 1");
  assert.notEqual(postIndex, -1);

  const sheet = model.sheets[postIndex]!;
  assert.deepEqual(sheet.columns.slice(0, 5), [
    "Tipo de linha", "Código do módulo", "Módulo", "Código da rubrica", "Rubrica",
  ]);
  assert.ok(sheet.rows.some((row) => row[0] === "Rubrica" && row[3] && row[7] !== ""));
  assert.ok(sheet.rows.some((row) => row[0] === "Total do módulo" && row[7]));
  assert.match(String(sheet.rows.find((row) => row[0] === "Rubrica")?.[8]), /.+/);
  assert.match(model.disclaimer, /DEMONSTRATIVO/);
});
