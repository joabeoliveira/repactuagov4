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
