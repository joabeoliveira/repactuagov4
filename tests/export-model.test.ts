import test from "node:test";
import assert from "node:assert/strict";
import { buildExportWorkbookModel, buildSemDemoExportWorkbookModel } from "../src/server/export-model";
import { calculate, calculateLinkedAccount, calculateReadjustment, calculateRepactuation, calculateSemDemo, projectRenewal, simulateTaxTransition } from "../src/engine/index";
import { createDemoInput } from "../src/app/demo-input";

test("exportação detalha módulos e rubricas em uma aba para cada posto", () => {
  const input = createDemoInput();
  const result = calculate(input);
  assert.notEqual(result.status, "INVALID");

  const model = buildExportWorkbookModel(input, result);
  assert.equal(model.sheets.length, 7 + input.posts.length);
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
  const readjustment = calculateReadjustment(input, { indexRate: "0.04", retroactiveMonths: 2, base: "CONTRACT_TOTAL" }, result);
  const taxTransition = simulateTaxTransition(input, { creditableInputShare: "0.4", effectiveCreditRate: "0.25" }, result);
  const model = buildExportWorkbookModel(input, result, { renewal, linkedAccount, repactuation, readjustment, taxTransition });
  const sheets = model.sheets.map((sheet) => sheet.name);
  assert.ok(sheets.includes("Renovação Ano 2"));
  assert.ok(sheets.includes("Conta Vinculada"));
  assert.ok(sheets.includes("Repactuação"));
  assert.ok(sheets.includes("Reajuste"));
  assert.ok(sheets.includes("Revisão Tributária"));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Renovação Ano 2")?.rows.some((row) => row[0] === "Economia mensal (R$)"));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Conta Vinculada")?.rows.some((row) => row[0] === input.posts[0]!.id && row[4]));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Repactuação")?.rows.some((row) => row[0] === "TOTAL" && row[5]));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Reajuste")?.rows.some((row) => row[0] === "Contrato" && row[4]));
  assert.ok(model.sheets.find((sheet) => sheet.name === "Revisão Tributária")?.rows.some((row) => row[2] === "Total mensal e anual" && row[5]));
  assert.equal(model.sheets.find((sheet) => sheet.name === "Resumo Geral")?.rows.find((row) => row[0] === "Perfil tributário")?.[1], "Lucro Presumido");
});

test("SEM_DEMO exporta composição direta em workbook próprio sem abas da PCFP", () => {
  const input = {
    regime: "SEM_DEMO" as const,
    calculationId: "sem-demo-test",
    referenceDate: "2026-12-14",
    durationMonths: 12,
    items: [{ id: "serv-1", description: "Coleta mensal", unit: "m²", monthlyQuantity: "10", unitPrice: "25.50", priceSource: "Pesquisa local" }],
  };
  const result = calculateSemDemo(input);
  const model = buildSemDemoExportWorkbookModel(input, result);
  assert.deepEqual(model.sheets.map((sheet) => sheet.name), ["Resumo SEM_DEMO", "Itens SEM_DEMO"]);
  assert.ok(model.sheets[0]?.rows.some((row) => row[0] === "Custo mensal direto (R$)" && row[1] === "255.00"));
  assert.ok(model.sheets[1]?.rows.some((row) => row[0] === "serv-1" && row[5] === "255.00"));
  assert.match(model.disclaimer, /Não calcula módulos de mão de obra, encargos, BDI, tributos/);
});
