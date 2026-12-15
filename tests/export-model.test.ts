import test from "node:test";
import assert from "node:assert/strict";
import { buildExportWorkbookModel, formulaCell, isFormulaCell, sumFormula } from "../src/server/export-model";
import { calculate, calculateLinkedAccount, calculateRepactuation, Decimal, projectRenewal, simulateTaxTransition } from "../src/engine/index";
import { createDemoInput } from "../src/app/demo-input";

test("exportação detalha módulos e rubricas em uma aba para cada posto", () => {
  const input = createDemoInput();
  const result = calculate(input);
  assert.notEqual(result.status, "INVALID");

  const model = buildExportWorkbookModel(input, result);
  assert.ok(!model.sheets.some((candidate) => candidate.name === "Repactuação" || candidate.name === "Revisão Tributária" || candidate.name === "Repactua\u00e7\u00e3o" || candidate.name === "Revis\u00e3o Tribut\u00e1ria"));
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

test("exporta regimes e memórias auxiliares de renovação, conta vinculada e repactuação", () => {
  const input = createDemoInput();
  const result = calculate(input);
  const renewal = projectRenewal(input, { year: 2 }, result);
  const linkedAccount = calculateLinkedAccount(input, result);
  const repactuation = calculateRepactuation(input, { newSalaryBaseByPost: { [input.posts[0]!.id]: "1100" }, inputIndex: "0.05", retroactiveMonths: 2 }, result);
  const taxTransition = simulateTaxTransition(input, { creditableInputShare: "0.4", effectiveCreditRate: "0.25" }, result);
  const model = buildExportWorkbookModel(input, result, { renewal, linkedAccount, repactuation, taxTransition });
  const sheets = model.sheets.map((sheet) => sheet.name);
  assert.ok(sheets.includes("Renovação Ano 2"));
  assert.ok(sheets.includes("Conta Vinculada"));
  assert.ok(sheets.includes("Repactuação"));
  assert.ok(sheets.includes("Revisão Tributária"));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Renovação Ano 2")?.rows.some((row) => row[0] === "Economia mensal (R$)"));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Conta Vinculada")?.rows.some((row) => row[0] === input.posts[0]!.id && row[4]));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Repactuação")?.rows.some((row) => row[0] === "TOTAL" && row[5]));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Revisão Tributária")?.rows.some((row) => row[2] === "Total mensal e anual" && row[5]));
  assert.equal(model.sheets.find((sheet) => sheet.name === "Resumo Geral")?.rows.find((row) => row[0] === "Perfil tributário")?.[1], "Lucro Presumido");
});

test("modelo DEMO descreve fórmulas com valor em cache mantendo o snapshot do motor", () => {
  const input = createDemoInput();
  input.posts[0]!.salaryBase = "1000.00";
  const result = calculate(input);
  const model = buildExportWorkbookModel(input, result);
  const summary = model.sheets.find((sheet) => sheet.name === "Resumo Geral")!;
  const monthly = summary.rows.find((row) => row[0] === "Valor mensal total (R$)")?.[1];
  const globalCell = summary.rows.find((row) => String(row[0]).startsWith("Valor global estimado"))?.[1];
  assert.equal(monthly, result.contracts[0]!.totalMonthly);
  assert.ok(isFormulaCell(globalCell));
  assert.equal(globalCell.formula, "B14*B9");
  assert.equal(globalCell.value, new Decimal(result.contracts[0]!.totalMonthly).times(input.contract.durationMonths).toFixed(2));

  const post = model.sheets.find((sheet) => sheet.name === "Posto 1")!;
  const totalRow = post.rows.find((row) => row[0] === "Total do módulo" && row[1] === "M1")!;
  assert.ok(isFormulaCell(totalRow[7]));
  assert.equal(totalRow[7].formula, "SUM(H2:H5)");
  assert.equal(totalRow[7].value, result.contracts[0]!.posts[0]!.modules.find((module) => module.code === "M1")!.total);
});

test("helpers de fórmula normalizam entrada, ignoram vazios e rejeitam células textuais", () => {
  assert.deepEqual(formulaCell("=SUM(B2:B4)", "15.50"), { formula: "SUM(B2:B4)", value: "15.50" });
  assert.deepEqual(sumFormula("H", 2, ["10.00", "", null, "5.50"], "15.50"), { formula: "SUM(H2:H5)", value: "15.50" });
  assert.throws(() => sumFormula("H", 2, ["10.00", "texto"], "10.00"), /textual/);
  assert.throws(() => sumFormula("H", 2, ["10.00"], "99.00"), /não confere/);
});
