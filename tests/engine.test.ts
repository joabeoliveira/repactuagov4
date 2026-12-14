import test from "node:test";
import assert from "node:assert/strict";
import { calculate } from "../src/engine/index.js";
import type { CalculationInput, LegalParameter } from "../src/engine/types.js";

const parameter = (code: string, value: string, base?: LegalParameter["base"]): LegalParameter => ({
  id: `param-${code}`,
  code,
  value,
  base,
  effectiveFrom: "2020-01-01",
  status: "HOMOLOGATED",
  source: "fixture-test",
  legalReference: "fixture-test",
});

const baseParameters: LegalParameter[] = [
  parameter("DECIMO_TERCEIRO", "0.0833333333"),
  parameter("FERIAS_TERCO", "0.1111111111"),
  parameter("INSS", "0.20", "MODULE1_PLUS_21"),
  parameter("RAT", "0.01", "MODULE1_PLUS_21"),
  parameter("FAP", "1.00"),
  parameter("SALARIO_EDUCACAO", "0.025", "MODULE1_PLUS_21"),
  parameter("SISTEMA_S", "0.033", "MODULE1_PLUS_21"),
  parameter("INCRA", "0.00", "MODULE1_PLUS_21"),
  parameter("FGTS", "0.08", "MODULE1_PLUS_21"),
  parameter("DESCONTO_VT", "0.06"),
  parameter("AVISO_PREVIO_INDENIZADO", "0.0042"),
  parameter("AVISO_PREVIO_TRABALHADO", "0.0194"),
  parameter("MULTA_FGTS", "0.032"),
  parameter("FERIAS_REPOSICAO", "0.0093"),
  parameter("AUSENCIAS_LEGAIS", "0.0028"),
  parameter("PATERNIDADE", "0.0002"),
  parameter("ACIDENTE", "0.0003"),
  parameter("MATERNIDADE", "0.0007"),
  parameter("INTRAJORNADA", "0.0682"),
  parameter("CUSTO_INDIRETO", "0.03"),
  parameter("LUCRO", "0.06"),
  parameter("ISS", "0.05"),
  parameter("TRIBUTOS_POR_FORA", "0.00"),
];

function input(overrides: Partial<CalculationInput> = {}): CalculationInput {
  return {
    calculationId: "test-001",
    referenceDate: "2026-01-01",
    regime: "DEMO",
    taxProfile: { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" },
    contract: { municipalityId: "BR-TEST", issRate: "0.05", durationMonths: 12, workingDaysPerMonth: 22 },
    parameters: baseParameters,
    posts: [{
      id: "post-1", code: "TEST-44", role: "Testador", quantity: "1", schedule: "44H_SEG_SAB",
      coverageFactor: "1", salaryBase: "1000.00",
      allowances: { insalubrityRate: "0", dangerRate: "0", nightRate: "0" },
      benefits: { transportFare: "5.00", transportTripsPerDay: 2, foodAllowance: "0", employeeCoparticipation: "0" },
      replacement: { vacationSubstitute: true, intradaySubstitute: false }, inputs: [],
    }],
    globalInputs: [],
    ...overrides,
  };
}

test("calcula VT líquido com teto em zero", () => {
  const result = calculate(input({
    posts: [{
      ...input().posts[0]!,
      salaryBase: "5000.00",
      benefits: { transportFare: "4.54", transportTripsPerDay: 2, foodAllowance: "0", employeeCoparticipation: "0" },
    }],
  }));
  assert.equal(result.status, "VALID_WITH_WARNINGS");
  assert.ok(result.warnings.some((warning) => warning.code === "VT_NET_VALUE_CLAMPED_TO_ZERO"));
  const benefits = result.contracts[0]!.posts[0]!.modules.find((module) => module.code === "M2.3")!;
  const net = benefits.rubrics.find((rubric) => rubric.code === "M23_VT_NET");
  assert.equal(net?.value, "0.00");
  assert.equal(benefits.total, "0.00");
});

test("aplica fator de cobertura e quantidade de postos", () => {
  const result = calculate(input({
    posts: [{ ...input().posts[0]!, coverageFactor: "2", quantity: "3", schedule: "12X36_NOTURNO" }],
  }));
  const post = result.contracts[0]!.posts[0]!;
  assert.equal(post.costPerPost, post.employeeCost === "0.00" ? "0.00" : (Number(post.employeeCost) * 2).toFixed(2));
  assert.equal(post.contractCost, (Number(post.costPerPost) * 3).toFixed(2));
});

test("consolida módulos com quantidade e fator de cada posto", () => {
  const firstPost = input().posts[0]!;
  const result = calculate(input({
    posts: [
      { ...firstPost, id: "post-1", salaryBase: "1000.00", quantity: "3", coverageFactor: "2" },
      { ...firstPost, id: "post-2", salaryBase: "2000.00", quantity: "2", coverageFactor: "1" },
    ],
  }));
  const contract = result.contracts[0]!;
  const module1 = contract.modules.find((module) => module.code === "M1")!;
  const module6 = contract.modules.find((module) => module.code === "M6")!;

  assert.equal(module1.total, "10000.00");
  assert.equal(module1.rubrics.find((rubric) => rubric.code === "M1_SALARY_BASE")?.value, "10000.00");
  assert.equal(module6.total, contract.totalMonthly);
});

test("mensaliza item do Módulo 5 com valor residual", () => {
  const result = calculate(input({
    globalInputs: [{ id: "eq-1", code: "EQUIP", label: "Equipamento", quantity: "2", unitValue: "1200.00", residualValue: "200.00", usefulLifeMonths: "20", priceSource: "fixture" }],
  }));
  const rubric = result.contracts[0]!.posts[0]!.modules.find((module) => module.code === "M5")!.rubrics[0]!;
  assert.equal(rubric.value, "100.00");
});

test("material de consumo usa quantidade mensal e dispensa vida útil e valor residual", () => {
  const result = calculate(input({
    globalInputs: [{ id: "saneante", category: "MATERIAIS", quantity: "3", unitValue: "10.00" }],
  }));
  const rubric = result.contracts[0]!.posts[0]!.modules.find((module) => module.code === "M5")!.rubrics[0]!;
  assert.equal(result.status, "VALID_WITH_WARNINGS");
  assert.equal(rubric.value, "30.00");
  assert.ok(rubric.formula.startsWith("quantidade mensal × preço unitário"));
});

test("uniformes e EPIs são mensalizados pelo intervalo de reposição", () => {
  const result = calculate(input({
    globalInputs: [{ id: "uniforme", category: "UNIFORMES", quantity: "2", unitValue: "120.00", replacementFrequencyMonths: "12" }],
  }));
  const rubric = result.contracts[0]!.posts[0]!.modules.find((module) => module.code === "M5")!.rubrics[0]!;
  assert.equal(rubric.value, "20.00");
});

test("equipamentos sem residual informado usam valor residual zero", () => {
  const result = calculate(input({
    globalInputs: [{ id: "equip", category: "EQUIPAMENTOS", quantity: "2", unitValue: "1200.00", usefulLifeMonths: "20" }],
  }));
  const rubric = result.contracts[0]!.posts[0]!.modules.find((module) => module.code === "M5")!.rubrics[0]!;
  assert.equal(rubric.value, "120.00");
});

test("rateia insumo global entre postos elegíveis sem duplicação, inclusive centavos", () => {
  const first = input().posts[0]!;
  const result = calculate(input({
    posts: [
      { ...first, id: "p1", quantity: "1", coverageFactor: "2" },
      { ...first, id: "p2", quantity: "1", coverageFactor: "1" },
      { ...first, id: "p3", quantity: "4", coverageFactor: "1" },
    ],
    globalInputs: [{ id: "shared", label: "Material", allocation: "GLOBAL", eligiblePostIds: ["p1", "p2"], quantity: "1", unitValue: "100", residualValue: "0", usefulLifeMonths: "1", priceSource: "teste" }],
  }));
  const contract = result.contracts[0]!;
  const m5 = contract.modules.find((item) => item.code === "M5")!;
  assert.equal(m5.total, "100.00");
  assert.equal(contract.posts[0]!.contractModules?.find((item) => item.code === "M5")?.total, "66.67");
  assert.equal(contract.posts[1]!.contractModules?.find((item) => item.code === "M5")?.total, "33.33");
  assert.equal(contract.posts[2]!.contractModules?.find((item) => item.code === "M5")?.total, "0.00");
  assert.equal(contract.modules.find((item) => item.code === "M6")?.total, contract.totalMonthly);
});

test("distingue insumos por empregado e por posto", () => {
  const result = calculate(input({
    posts: [{ ...input().posts[0]!, quantity: "3", coverageFactor: "2" }],
    globalInputs: [
      { id: "employee", allocation: "EMPLOYEE", postId: "post-1", quantity: "1", unitValue: "10", residualValue: "0", usefulLifeMonths: "1", priceSource: "teste" },
      { id: "post", allocation: "POST", postId: "post-1", quantity: "1", unitValue: "10", residualValue: "0", usefulLifeMonths: "1", priceSource: "teste" },
    ],
  }));
  const m5 = result.contracts[0]!.modules.find((item) => item.code === "M5")!;
  assert.equal(m5.total, "90.00");
});

test("rejeita rateio sem postos elegíveis e vida útil inválida", () => {
  const item = { id: "bad", allocation: "GLOBAL" as const, eligiblePostIds: [], quantity: "1", unitValue: "10", residualValue: "0", usefulLifeMonths: "0" };
  const result = calculate(input({ globalInputs: [item] }));
  assert.equal(result.status, "INVALID");
  assert.ok(result.validationErrors.some((error) => error.code === "INPUT_ALLOCATION_INVALID"));
  assert.ok(result.validationErrors.some((error) => error.code === "INPUT_VALUE_INVALID"));
});

test("aplica custos indiretos ao total global sem repetir insumos", () => {
  const first = input().posts[0]!;
  const parameters = baseParameters.map((item) => ({ ...item, value: item.code === "CUSTO_INDIRETO" ? "0.10" : "0" }));
  const result = calculate(input({
    parameters,
    taxProfile: { type: "LUCRO_PRESUMIDO", pis: "0", cofins: "0" },
    posts: [
      { ...first, id: "p1", salaryBase: "0", quantity: "1", coverageFactor: "2", benefits: { ...first.benefits, transportFare: "0" } },
      { ...first, id: "p2", salaryBase: "0", quantity: "1", coverageFactor: "1", benefits: { ...first.benefits, transportFare: "0" } },
    ],
    globalInputs: [{ id: "global", allocation: "GLOBAL", eligiblePostIds: ["p1", "p2"], quantity: "1", unitValue: "100", residualValue: "0", usefulLifeMonths: "1", priceSource: "teste" }],
  }));
  assert.equal(result.contracts[0]!.modules.find((item) => item.code === "M5")?.total, "100.00");
  assert.equal(result.contracts[0]!.totalMonthly, "110.00");
});

test("não repete alertas de parâmetros por cálculos auxiliares de insumos", () => {
  const parameters = baseParameters.map((item) => item.code === "CUSTO_INDIRETO" ? { ...item, status: "DRAFT" as const } : item);
  const result = calculate(input({ parameters }));
  assert.equal(result.warnings.filter((warning) => warning.message.includes("CUSTO_INDIRETO")).length, 1);
});

test("distribui centavo indivisível sem alterar o total", () => {
  const first = input().posts[0]!;
  const result = calculate(input({
    posts: ["p1", "p2", "p3"].map((id) => ({ ...first, id })),
    globalInputs: [{ id: "centavo", allocation: "GLOBAL", eligiblePostIds: ["p1", "p2", "p3"], quantity: "1", unitValue: "0.01", residualValue: "0", usefulLifeMonths: "1", priceSource: "teste" }],
  }));
  const posts = result.contracts[0]!.posts;
  assert.deepEqual(posts.map((post) => post.contractModules?.find((item) => item.code === "M5")?.total), ["0.01", "0.00", "0.00"]);
  assert.equal(result.contracts[0]!.modules.find((item) => item.code === "M5")?.total, "0.01");
});
