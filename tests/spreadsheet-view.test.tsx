import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", source: "export default {};", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

import { calculate } from "../src/engine/index";
import { createDemoInput } from "../src/app/demo-input";
import { formatCurrency } from "../src/app/currency-input";
import {
  applyCellEdit,
  buildSpreadsheetGrid,
  cellAddress,
  columnLetter,
  parsePtBrCurrency,
  parsePtBrDecimal,
  parsePtBrPercentToRate,
} from "../src/app/spreadsheet-model";
const { SpreadsheetView } = await import("../src/app/spreadsheet-view");

test("gera letras de coluna e endereços A1 corretamente", () => {
  assert.equal(columnLetter(0), "A");
  assert.equal(columnLetter(1), "B");
  assert.equal(columnLetter(2), "C");
  assert.equal(columnLetter(25), "Z");
  assert.equal(columnLetter(26), "AA");
  assert.equal(cellAddress(0, 0), "A1");
  assert.equal(cellAddress(4, 2), "C5");
  assert.equal(cellAddress(17, 3), "D18");
});

test("faz parse e validação de moeda, percentual e decimais no padrão brasileiro", () => {
  assert.deepEqual(parsePtBrCurrency("1.234,56"), { ok: true, value: "1234.56" });
  assert.deepEqual(parsePtBrCurrency("R$ 2.500,5"), { ok: true, value: "2500.50" });
  assert.deepEqual(parsePtBrCurrency("1800"), { ok: true, value: "1800.00" });
  assert.equal(parsePtBrCurrency("-10,00").ok, false);
  assert.equal(parsePtBrCurrency("1.23").ok, false);
  assert.equal(parsePtBrCurrency("abc").ok, false);

  assert.deepEqual(parsePtBrPercentToRate("20%"), { ok: true, rate: "0.2", percentDisplay: "20,00%" });
  assert.deepEqual(parsePtBrPercentToRate("6,5"), { ok: true, rate: "0.065", percentDisplay: "6,50%" });
  assert.equal(parsePtBrPercentToRate("120%").ok, false);
  assert.equal(parsePtBrPercentToRate("-5%").ok, false);

  assert.deepEqual(parsePtBrDecimal("1,5", { allowZero: false }), { ok: true, value: "1.5" });
  assert.equal(parsePtBrDecimal("0", { allowZero: false }).ok, false);
});

test("constrói a grade com dados editáveis, módulos 1 a 6, subtotais e totais do contrato", () => {
  const input = createDemoInput();
  input.posts[0]!.salaryBase = "2000.00";
  input.posts[0]!.quantity = "3";
  input.posts[0]!.allowances.dangerRate = "0.3";
  const result = calculate(input);
  const grid = buildSpreadsheetGrid(input, result, formatCurrency);

  assert.equal(grid.columns.length, 4);
  assert.equal(grid.columns[0]?.letter, "A");
  assert.equal(grid.columns[1]?.letter, "B");
  assert.equal(grid.columns[2]?.title, "LIM-44 · Servente de limpeza");
  assert.equal(grid.columns[3]?.title, "Total do contrato");

  const salaryRow = grid.rows.find((row) => row.id === "input-salaryBase");
  assert.ok(salaryRow);
  assert.equal(salaryRow.cells[0]?.editable, true);
  assert.equal(salaryRow.cells[0]?.displayValue, "R$ 2.000,00");
  assert.equal(salaryRow.cells[1]?.isContractTotal, true);
  assert.equal(salaryRow.cells[1]?.displayValue, "—");

  const dangerRubric = grid.rows.find((row) => row.id === "rubric-M1-M1_DANGER");
  assert.ok(dangerRubric);
  assert.equal(dangerRubric.cells[0]?.editable, false);
  assert.equal(dangerRubric.cells[0]?.rateDisplay, "30,00%");
  assert.equal(dangerRubric.cells[0]?.displayValue, "R$ 600,00");
  assert.match(dangerRubric.cells[0]?.formulaText ?? "", /salário-base/);

  for (const modCode of ["M1", "M2.1", "M2.2", "M2.3", "M3", "M4", "M5", "M6"]) {
    assert.ok(grid.rows.some((row) => row.id === `subtotal-${modCode}`), `Falta subtotal de ${modCode}`);
  }

  const globalRow = grid.rows.find((row) => row.id === "summary-global-contract");
  assert.ok(globalRow);
  assert.equal(globalRow.cells[1]?.isContractTotal, true);
  assert.match(globalRow.cells[1]?.displayValue ?? "", /^R\$ /);
});

test("aplica edições na grade respeitando cobertura por escala e mantendo último valor válido em erro", () => {
  const input = createDemoInput();

  const salaryEdit = applyCellEdit(input, 0, "salaryBase", "1.518,00");
  assert.equal(salaryEdit.ok, true);
  if (salaryEdit.ok) {
    assert.equal(salaryEdit.nextInput.posts[0]?.salaryBase, "1518.00");
  }

  const invalidEdit = applyCellEdit(input, 0, "salaryBase", "invalido");
  assert.equal(invalidEdit.ok, false);

  const scheduleAuto = applyCellEdit(input, 0, "schedule", "12X36_DIURNO", new Set());
  assert.equal(scheduleAuto.ok, true);
  if (scheduleAuto.ok) {
    assert.equal(scheduleAuto.nextInput.posts[0]?.coverageFactor, "2");
  }

  const manualCoverage = applyCellEdit(input, 0, "coverageFactor", "1,5");
  assert.equal(manualCoverage.ok, true);
  if (manualCoverage.ok) {
    assert.equal(manualCoverage.markCoverageAdjusted, "post-1");
    assert.equal(manualCoverage.nextInput.posts[0]?.coverageFactor, "1.5");
    const scheduleManual = applyCellEdit(
      manualCoverage.nextInput,
      0,
      "schedule",
      "POSTO_24H",
      new Set(["post-1"]),
    );
    assert.equal(scheduleManual.ok, true);
    if (scheduleManual.ok) {
      assert.equal(scheduleManual.nextInput.posts[0]?.coverageFactor, "1.5");
    }
  }
});

test("renderiza SpreadsheetView em SSR com atributos de acessibilidade, barra de fórmulas e aviso demonstrativo", () => {
  const input = createDemoInput();
  input.posts[0]!.salaryBase = "1800.00";
  const result = calculate(input);

  const html = renderToStaticMarkup(
    <SpreadsheetView
      input={input}
      result={result}
      onChange={() => {}}
      formatCurrency={formatCurrency}
    />,
  );

  assert.match(html, /role="grid"/);
  assert.match(html, /role="columnheader"/);
  assert.match(html, /role="gridcell"/);
  assert.match(html, /aria-selected="true"/);
  assert.match(html, /aria-readonly="true"/);
  assert.match(html, /aria-readonly="false"/);
  assert.match(html, /Valores demonstrativos e não homologados/);
  assert.match(html, /Adicionar posto/);
  assert.match(html, /Total do contrato/);
  assert.match(html, /C2/);
  assert.match(html, /Subtotal Módulo 1/);
  assert.match(html, /Valor global do contrato/);
});

test("renderiza alerta de validação sem ocultar células editáveis quando cálculo está inválido", () => {
  const input = createDemoInput();
  input.posts[0]!.coverageFactor = "0";
  const result = calculate(input);
  assert.equal(result.status, "INVALID");

  const html = renderToStaticMarkup(
    <SpreadsheetView
      input={input}
      result={result}
      onChange={() => {}}
      formatCurrency={formatCurrency}
    />,
  );

  assert.match(html, /Cálculo temporariamente indisponível/);
  assert.match(html, /Salário-base \(R\$\)/);
});
