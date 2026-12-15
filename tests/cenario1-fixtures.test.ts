import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { calculate, Decimal } from "../src/engine/index";
import type { CalculationInput, CalculationResult } from "../src/engine/types";

interface FixtureFile {
  id: string;
  status: string;
  demonstrative: boolean;
  homologation: { status: string; gap: string };
  description: string;
  notice: string;
  source: { type: string; reference: string; validatedBy: null };
  input: CalculationInput;
  expected: { status: string };
}

function loadFixture(fileName: string): FixtureFile {
  const path = fileURLToPath(new URL(`../fixtures/${fileName}`, import.meta.url));
  return JSON.parse(readFileSync(path, "utf8")) as FixtureFile;
}

/** Calcula comprovando que o motor não faz chamadas de rede. */
function calculateOffline(input: CalculationInput): CalculationResult {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error("O cálculo do motor não deve depender de rede");
  }) as typeof globalThis.fetch;
  try {
    return calculate(input);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function assertFixtureDemonstrativa(fixture: FixtureFile): void {
  assert.equal(fixture.demonstrative, true);
  assert.equal(fixture.status, "DEMONSTRATIVO_NAO_HOMOLOGADO");
  assert.equal(fixture.homologation.status, "NAO_HOMOLOGADO");
  for (const term of ["DEMONSTRATIVO", "NÃO HOMOLOGADO"]) {
    assert.ok(fixture.description.toUpperCase().includes(term), `descrição deve conter ${term}`);
    assert.ok(fixture.notice.toUpperCase().includes("DEMONSTRATIV"), `observação deve conter ${term}`);
  }
  const gap = fixture.homologation.gap.toLowerCase();
  assert.ok(gap.includes("2019"), "lacuna deve citar a série 2019");
  assert.ok(gap.includes(".xlsx"), "lacuna deve citar os anexos .xlsx");
  assert.ok(gap.includes("compras.gov"), "lacuna deve citar o Compras.gov");
  assert.equal(fixture.source.validatedBy, null);
  for (const parameter of fixture.input.parameters) {
    assert.equal(parameter.status, "DRAFT", `parâmetro ${parameter.code} não pode constar como homologado`);
    assert.match(parameter.source ?? "", /não homologado/i);
  }
  assert.equal(fixture.expected.status, "PREENCHER_APOS_HOMOLOGACAO");
}

function assertResultadoMensalValido(result: CalculationResult): void {
  assert.ok(result.status === "VALID" || result.status === "VALID_WITH_WARNINGS", `status inesperado: ${result.status}`);
  assert.equal(result.validationErrors.length, 0);
  assert.equal(result.contracts.length, 1);
  const contract = result.contracts[0]!;
  const post = contract.posts[0]!;
  assert.ok(new Decimal(contract.totalMonthly).gt(0), "total mensal deve ser maior que zero");
  assert.ok(new Decimal(post.employeeCost).gt(0), "custo por empregado deve ser maior que zero");
  assert.ok(new Decimal(post.costPerPost).gt(0), "custo por posto deve ser maior que zero");
  assert.ok(new Decimal(post.contractCost).gt(0), "custo do contrato deve ser maior que zero");
  assert.equal(contract.totalMonthly, post.contractCost);
}

test("Cenário 1 — fixture demonstrativa de limpeza 44h/semana é rotulada e calcula sem rede", () => {
  const fixture = loadFixture("06-limpeza-44h-demonstrativo.json");
  assertFixtureDemonstrativa(fixture);
  assert.match(fixture.input.calculationId, /demonstrativo/);

  const post = fixture.input.posts[0]!;
  assert.equal(fixture.input.posts.length, 1);
  assert.equal(post.schedule, "44H_SEG_SAB");
  assert.equal(post.quantity, "1");
  assert.equal(post.coverageFactor, "1");

  const result = calculateOffline(fixture.input);
  assertResultadoMensalValido(result);

  const calculated = result.contracts[0]!.posts[0]!;
  assert.equal(new Decimal(calculated.coverageFactor).toFixed(2), "1.00");
  assert.equal(calculated.contractCost, calculated.employeeCost, "44h/semana: 1 empregado por posto");
  assert.equal(result.contracts[0]!.totalMonthly, calculated.employeeCost);
  assert.ok(result.contracts[0]!.modules.some((module) => module.code === "M1"));
  assert.ok(result.contracts[0]!.modules.some((module) => module.code === "M6"));

  const again = calculateOffline(fixture.input);
  assert.equal(again.status, result.status);
  assert.equal(again.contracts[0]!.totalMonthly, result.contracts[0]!.totalMonthly);
});

test("Cenário 1 — fixture demonstrativa de vigilância 12x36 é rotulada, cobre 2 empregados e calcula sem rede", () => {
  const fixture = loadFixture("07-vigilancia-12x36-demonstrativo.json");
  assertFixtureDemonstrativa(fixture);
  assert.match(fixture.input.calculationId, /demonstrativo/);

  const post = fixture.input.posts[0]!;
  assert.equal(fixture.input.posts.length, 1);
  assert.equal(post.schedule, "12X36_NOTURNO");
  assert.equal(post.quantity, "1");
  assert.ok(new Decimal(post.coverageFactor).gt(1), "escala 12x36 exige cobertura maior que 1");
  assert.equal(post.coverageFactor, "2");
  assert.equal(String(fixture.input.contract.workingDaysPerMonth), "15");

  const result = calculateOffline(fixture.input);
  assertResultadoMensalValido(result);

  const calculated = result.contracts[0]!.posts[0]!;
  assert.equal(new Decimal(calculated.coverageFactor).toFixed(2), "2.00");
  const expectedPostCost = new Decimal(calculated.employeeCost).times(2);
  assert.equal(calculated.contractCost, expectedPostCost.toFixed(2), "12x36: posto custa 2 empregados");
  assert.equal(new Decimal(result.contracts[0]!.totalMonthly).gt(calculated.employeeCost), true);

  const again = calculateOffline(fixture.input);
  assert.equal(again.status, result.status);
  assert.equal(again.contracts[0]!.totalMonthly, result.contracts[0]!.totalMonthly);
});
