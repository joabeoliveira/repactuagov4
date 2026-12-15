import test from "node:test";
import assert from "node:assert/strict";
import { calculate, calculateByCompetence, calculateLinkedAccount, calculateReadjustment, calculateReequilibrium, calculateRepactuation, calculateServicePlan, calculateServiceReadjustment, calculateServiceReequilibrium, decimalString, getTaxTransitionYearRule, listTaxTransitionSchedule, projectRenewal, projectServiceRenewal, projectTaxScheduleByCompetence, simulateTaxTransition, Decimal } from "../src/engine/index.js";
import type { CalculationInput, LegalParameter, ServicePlanInput, TaxProfile } from "../src/engine/types.js";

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

function moduleOf(result: ReturnType<typeof calculate>, code: string) {
  return result.contracts[0]!.modules.find((item) => item.code === code)!;
}

function rubricOf(result: ReturnType<typeof calculate>, moduleCode: string, rubricCode: string) {
  return moduleOf(result, moduleCode).rubrics.find((item) => item.code === rubricCode)!;
}

test("aplica os quatro perfis tributários, ISS de 5% e tributos por dentro/fora", () => {
  const profiles: TaxProfile[] = [
    { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" },
    { type: "LUCRO_REAL", effectivePis: "0.0165", effectiveCofins: "0.076" },
    { type: "SIMPLES_ANEXO_IV", pis: "0.001", cofins: "0.004" },
    { type: "DESONERADO_CPRB", cprb: "0.02", reoneration: "0" },
  ];
  const parameters = [...baseParameters, parameter("DAS", "0.045"), parameter("CPRB", "0.015")];
  for (const taxProfile of profiles) {
    const result = calculate(input({
      taxProfile,
      parameters: parameters.map((item) => item.code === "TRIBUTOS_POR_FORA" ? { ...item, value: "0.02" } : item),
      contract: { ...input().contract, municipalityId: "RJ" },
    }));
    assert.notEqual(result.status, "INVALID");
    assert.equal(rubricOf(result, "M6", "M6_TAX_IN_ISS").rate, "0.05");
    assert.equal(rubricOf(result, "M6", "M6_TAX_OUT").rate, "0.02");
    assert.ok(new Decimal(moduleOf(result, "M6").total).gt(rubricOf(result, "M6", "M6_PRICE_BEFORE_TAX").value));
    if (taxProfile.type === "LUCRO_REAL") {
      assert.equal(rubricOf(result, "M6", "M6_TAX_IN_PIS").rate, "0.0165");
      assert.equal(rubricOf(result, "M6", "M6_TAX_IN_COFINS").rate, "0.076");
    } else if (taxProfile.type === "SIMPLES_ANEXO_IV") {
      assert.equal(rubricOf(result, "M6", "M6_TAX_IN_DAS").rate, "0.045");
      assert.equal(rubricOf(result, "M2.2", "M22_SALARIO_EDUCACAO").value, "0.00");
      assert.equal(rubricOf(result, "M2.2", "M22_SISTEMA_S").value, "0.00");
      assert.equal(rubricOf(result, "M2.2", "M22_INCRA").value, "0.00");
    } else if (taxProfile.type === "DESONERADO_CPRB") {
      assert.equal(rubricOf(result, "M6", "M6_TAX_IN_CPRB").rate, "0.015");
      assert.equal(rubricOf(result, "M2.2", "M22_INSS").value, "0.00");
    } else {
      assert.equal(rubricOf(result, "M6", "M6_TAX_IN_PIS").rate, "0.0065");
      assert.equal(rubricOf(result, "M6", "M6_TAX_IN_COFINS").rate, "0.03");
    }
  }
});

test("projeta renovação com aviso reduzido e preserva insumos recorrentes", () => {
  const baseInput = input({
    globalInputs: [
      { id: "equip", category: "EQUIPAMENTOS", quantity: "2", unitValue: "1200", usefulLifeMonths: "20", residualValue: "0", priceSource: "fixture" },
      { id: "uniforme", category: "UNIFORMES", quantity: "2", unitValue: "120", replacementFrequencyMonths: "12", priceSource: "fixture" },
      { id: "epi", category: "EPI", quantity: "2", unitValue: "60", replacementFrequencyMonths: "12", priceSource: "fixture" },
      { id: "material", category: "MATERIAIS", quantity: "3", unitValue: "10", priceSource: "fixture" },
    ],
  });
  const baseResult = calculate(baseInput);
  const projection = projectRenewal(baseInput, { year: 2 }, baseResult);
  assert.equal(projection.renewedInput.globalInputs.find((item) => item.id === "equip")?.quantity, "0");
  assert.equal(projection.renewedInput.globalInputs.find((item) => item.id === "uniforme")?.quantity, "2");
  assert.equal(projection.renewedInput.globalInputs.find((item) => item.id === "epi")?.quantity, "2");
  assert.equal(projection.renewedInput.globalInputs.find((item) => item.id === "material")?.quantity, "3");
  assert.equal(rubricOf(projection.renewedResult, "M3", "M3_AVISO_PREVIO_TRABALHADO").value, "0.00");
  const baseIndemnified = new Decimal(rubricOf(baseResult, "M3", "M3_AVISO_PREVIO_INDENIZADO").value);
  const renewedIndemnified = new Decimal(rubricOf(projection.renewedResult, "M3", "M3_AVISO_PREVIO_INDENIZADO").value);
  assert.equal(renewedIndemnified.toFixed(2), baseIndemnified.times("0.10").toFixed(2));
  assert.equal(rubricOf(projection.renewedResult, "M5", "M5_uniforme").value, rubricOf(baseResult, "M5", "M5_uniforme").value);
  assert.equal(rubricOf(projection.renewedResult, "M5", "M5_epi").value, rubricOf(baseResult, "M5", "M5_epi").value);
  assert.equal(rubricOf(projection.renewedResult, "M5", "M5_material").value, rubricOf(baseResult, "M5", "M5_material").value);
  assert.ok(new Decimal(projection.monthlyEconomy).gt(0));
  assert.equal(projection.annualEconomy, decimalString(new Decimal(projection.monthlyEconomy).times(12)));
  assert.ok(projection.warnings.some((warning) => warning.code === "RENEWAL_WORKED_NOTICE_ZEROED"));
});

test("calcula Conta-Depósito Vinculada com 13º, férias, multa FGTS e M2.2 efetivo", () => {
  const result = calculate(input());
  const linked = calculateLinkedAccount(input(), result);
  const post = linked.posts[0]!;
  const module21 = moduleOf(result, "M2.1");
  const module3 = moduleOf(result, "M3");
  const expectedBase = new Decimal(module21.rubrics.find((row) => row.code === "M21_THIRTEENTH")!.value)
    .plus(module21.rubrics.find((row) => row.code === "M21_VACATION_THIRD")!.value)
    .plus(module3.rubrics.find((row) => row.code === "M3_MULTA_FGTS")!.value);
  const m22Rate = moduleOf(result, "M2.2").rubrics.reduce((sum, row) => sum.plus(row.rate ?? "0"), new Decimal(0));
  const expectedMonthly = expectedBase.plus(
    new Decimal(module21.rubrics.find((row) => row.code === "M21_THIRTEENTH")!.value)
      .plus(module21.rubrics.find((row) => row.code === "M21_VACATION_THIRD")!.value)
      .times(m22Rate),
  );
  assert.equal(post.module22EffectiveRate, m22Rate.toFixed(2));
  assert.equal(post.monthlyRetentionPerEmployee, expectedMonthly.toFixed(2));
  assert.equal(post.annualRetentionContract, decimalString(expectedMonthly.times(12)));
  assert.equal(linked.annualRetention, decimalString(new Decimal(linked.monthlyRetention).times(12)));
});

test("repactua salário, benefícios e insumos e calcula retroativo", () => {
  const currentInput = input({
    globalInputs: [{ id: "material", category: "MATERIAIS", quantity: "2", unitValue: "10", priceSource: "fixture" }],
  });
  const current = calculate(currentInput);
  const result = calculateRepactuation(currentInput, {
    newSalaryBaseByPost: { "post-1": "1100" },
    newBenefitsByPost: { "post-1": { transportFare: "6", foodAllowance: "120", employeeCoparticipation: "20" } },
    inputIndex: "0.10",
    retroactiveMonths: 3,
  }, current);
  assert.equal(result.revisedInput.posts[0]!.salaryBase, "1100.00");
  assert.equal(result.revisedInput.posts[0]!.benefits.transportFare, "6.00");
  assert.equal(result.revisedInput.posts[0]!.benefits.foodAllowance, "120.00");
  assert.equal(result.revisedInput.globalInputs[0]!.unitValue, "11.00");
  assert.equal(rubricOf(result.revisedResult, "M2.3", "M23_VT_NET").value, "198.00");
  assert.equal(rubricOf(result.revisedResult, "M2.3", "M23_FOOD").value, "100.00");
  assert.ok(new Decimal(result.monthlyDifference).gt(0));
  assert.equal(result.retroactiveDifference, decimalString(new Decimal(result.monthlyDifference).times(3)));
  assert.equal(result.posts[0]!.currentMonthly, current.contracts[0]!.posts[0]!.contractCost);
  assert.equal(result.posts[0]!.retroactiveDifference, decimalString(new Decimal(result.posts[0]!.monthlyDifference).times(3)));
});

test("aplica índice por posto a insumos em globalInputs associados ao posto", () => {
  const first = input().posts[0]!;
  const currentInput = input({
    posts: [{ ...first, id: "post-1" }, { ...first, id: "post-2", code: "TEST-2" }],
    globalInputs: [{ id: "post-item", category: "MATERIAIS", allocation: "POST", postId: "post-2", quantity: "1", unitValue: "100", priceSource: "fixture" }],
  });
  const result = calculateRepactuation(currentInput, {
    inputIndex: "0.02",
    inputIndexByPost: { "post-2": "0.10" },
    retroactiveMonths: 0,
  });
  assert.equal(result.revisedInput.globalInputs[0]!.unitValue, "110.00");
});

test("simula transição CBS/IBS com diferenças mensais, anuais e pesos por posto", () => {
  const scenario = input({ globalInputs: [
    { id: "material", category: "MATERIAIS", quantity: "2", unitValue: "100", priceSource: "fixture" },
  ] });
  const base = calculate(scenario);
  const projection = simulateTaxTransition(scenario, {}, base);
  const post = projection.posts[0]!;
  assert.equal(projection.targetRate, "0.063");
  assert.equal(projection.currentMonthlyTotal, base.contracts[0]!.totalMonthly);
  assert.equal(projection.annualDifference, decimalString(new Decimal(projection.monthlyDifference).times(12)));
  assert.equal(post.annualDifference, decimalString(new Decimal(post.monthlyDifference).times(12)));
  assert.equal(new Decimal(post.laborSharePercent).plus(post.inputsSharePercent).toFixed(2), "100.00");
  assert.equal(projection.posts.length, scenario.posts.length);
});

test("considera CBS/IBS na base do ISS e limita créditos ao tributo estimado", () => {
  const scenario = input({ globalInputs: [
    { id: "material", category: "MATERIAIS", quantity: "2", unitValue: "100", priceSource: "fixture" },
  ] });
  const base = calculate(scenario);
  const withoutIssBase = simulateTaxTransition(scenario, {}, base);
  const withIssBase = simulateTaxTransition(scenario, { includeInIssBase: true }, base);
  const withCredit = simulateTaxTransition(scenario, { creditableInputShare: 1, effectiveCreditRate: 1 }, base);
  assert.ok(new Decimal(withIssBase.simulatedMonthlyTotal).gt(withoutIssBase.simulatedMonthlyTotal));
  assert.ok(new Decimal(withCredit.effectiveCreditMonthly).lte(new Decimal(withCredit.targetRate).times(withCredit.posts[0]!.currentMonthly)));
  assert.ok(new Decimal(withCredit.simulatedMonthlyTotal).lt(withoutIssBase.simulatedMonthlyTotal));
});

test("mantém a carga do Simples sem híbrido e alerta para opção híbrida voluntária", () => {
  const scenario = input({ taxProfile: { type: "SIMPLES_ANEXO_IV", pis: "0.01", cofins: "0.02" } });
  const base = calculate(scenario);
  const unchanged = simulateTaxTransition(scenario, {}, base);
  const hybrid = simulateTaxTransition(scenario, { hybridRegime: true, hybridRetainedTaxRate: "0.02" }, base);
  assert.equal(unchanged.simulatedMonthlyTotal, unchanged.currentMonthlyTotal);
  assert.ok(unchanged.warnings.some((warning) => warning.code === "TAX_TRANSITION_SIMPLES_NO_LOAD_CHANGE"));
  assert.ok(hybrid.warnings.some((warning) => warning.code === "TAX_TRANSITION_HYBRID_VOLUNTARY_OPTION"));
  assert.ok(hybrid.warnings.some((warning) => warning.code === "TAX_TRANSITION_EFFECTIVE_LOAD_REQUIRES_EVIDENCE"));
  assert.ok(new Decimal(hybrid.simulatedMonthlyTotal).gt(hybrid.currentMonthlyTotal));
});

test("rejeita alíquota alvo de transição fora da faixa", () => {
  assert.throws(() => simulateTaxTransition(input(), { targetRate: "1.01" }), /TAX_TRANSITION_TARGET_RATE_INVALID/);
});

test("simula perfis Lucro Presumido, Lucro Real, Simples híbrido e CPRB", () => {
  const profiles: TaxProfile[] = [
    { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" },
    { type: "LUCRO_REAL", effectivePis: "0.0165", effectiveCofins: "0.076" },
    { type: "SIMPLES_ANEXO_IV", pis: "0.01", cofins: "0.02" },
    { type: "DESONERADO_CPRB", cprb: "0.02", reoneration: "0" },
  ];
  for (const taxProfile of profiles) {
    const scenario = input({ taxProfile });
    const base = calculate(scenario);
    const projection = simulateTaxTransition(scenario, {
      hybridRegime: taxProfile.type === "SIMPLES_ANEXO_IV",
      hybridRetainedTaxRate: "0.02",
    }, base);
    assert.equal(projection.currentRegime, taxProfile.type);
    assert.ok(new Decimal(projection.simulatedMonthlyTotal).gt(0));
  }
});

test("reajuste em sentido estrito incide só sobre o Módulo 5 e exige 12 meses", () => {
  const scenario = input({
    globalInputs: [{ id: "insumo-1", category: "MATERIAIS", quantity: "10", unitValue: "20", priceSource: "fixture" }],
  });
  const base = calculate(scenario);
  const baseM5 = moduleOf(base, "M5").total;
  const projection = calculateReadjustment(scenario, {
    indexName: "IPCA", indexRate: "0.05", applicationDate: "2027-01-01", retroactiveMonths: 2,
  }, base);
  assert.equal(projection.monthsBetween, 12);
  assert.equal(moduleOf(projection.readjustedResult, "M5").total, decimalString(new Decimal(baseM5).times("1.05")));
  assert.equal(moduleOf(projection.readjustedResult, "M1").total, moduleOf(base, "M1").total);
  assert.ok(new Decimal(projection.monthlyDifference).gt(0));
  assert.equal(projection.retroactiveDifference, decimalString(new Decimal(projection.monthlyDifference).times(2)));
  assert.ok(projection.warnings.some((warning) => warning.code === "READJUSTMENT_INPUTS_ONLY"));
  assert.throws(
    () => calculateReadjustment(scenario, { indexRate: "0.05", applicationDate: "2026-12-31" }, base),
    /READJUSTMENT_INTERVAL_BELOW_12_MONTHS/,
  );
});

test("reajuste com extensão à mão de obra alerta sobre bis in idem", () => {
  const scenario = input();
  const base = calculate(scenario);
  const projection = calculateReadjustment(scenario, {
    indexRate: "0.05", applicationDate: "2027-01-01", applyToLabor: true,
  }, base);
  assert.equal(projection.readjustedInput.posts[0]!.salaryBase, "1050.00");
  assert.ok(projection.warnings.some((warning) => warning.code === "READJUSTMENT_LABOR_BIS_IN_IDEM"));
});

test("reequilíbrio quantifica variação documentada e retroativo", () => {
  const scenario = input();
  const base = calculate(scenario);
  const projection = calculateReequilibrium(scenario, {
    variations: { labor: "0.10", inputs: "0.05" }, retroactiveMonths: 3, justification: "Fato imprevisível documentado",
  }, base);
  assert.equal(projection.revisedInput.posts[0]!.salaryBase, "1100.00");
  assert.ok(new Decimal(projection.monthlyDifference).gt(0));
  assert.equal(projection.retroactiveDifference, decimalString(new Decimal(projection.monthlyDifference).times(3)));
  assert.ok(projection.warnings.some((warning) => warning.code === "REEQUILIBRIUM_REQUIRES_EVIDENCE"));
  assert.ok(!projection.warnings.some((warning) => warning.code === "REEQUILIBRIUM_JUSTIFICATION_MISSING"));
  const semJustificativa = calculateReequilibrium(scenario, { variations: { labor: "0.10" } }, base);
  assert.ok(semJustificativa.warnings.some((warning) => warning.code === "REEQUILIBRIUM_JUSTIFICATION_MISSING"));
});

test("perfil CPRB com reoneração parcial mantém a parcela de INSS informada", () => {
  const scenario = input({ taxProfile: { type: "DESONERADO_CPRB", cprb: "0.01", reoneration: "0.05" } });
  const result = calculate(scenario);
  assert.equal(rubricOf(result, "M2.2", "M22_INSS").rate, "0.05");
  assert.ok(new Decimal(rubricOf(result, "M2.2", "M22_INSS").value).gt(0));
});

test("calcula preço mensal por competência resolvendo parâmetros por vigência", () => {
  const scenario = input({
    referenceDate: "2026-10-01",
    contract: { ...input().contract, durationMonths: 6 },
    parameters: [
      ...baseParameters.filter((item) => item.code !== "TRIBUTOS_POR_FORA"),
      { id: "tpf-1", code: "TRIBUTOS_POR_FORA", value: "0", effectiveFrom: "2020-01-01", effectiveTo: "2026-12-31", status: "HOMOLOGATED" as const },
      { id: "tpf-2", code: "TRIBUTOS_POR_FORA", value: "0.05", effectiveFrom: "2027-01-01", status: "HOMOLOGATED" as const },
    ],
  });
  const projection = calculateByCompetence(scenario);
  assert.equal(projection.months.length, 6);
  assert.equal(projection.months[0]!.competence, "2026-10");
  assert.equal(projection.months[5]!.competence, "2027-03");
  assert.equal(projection.months[0]!.totalMonthly, projection.months[2]!.totalMonthly);
  assert.notEqual(projection.months[0]!.totalMonthly, projection.months[3]!.totalMonthly);
  assert.equal(projection.variesByCompetence, true);
  const sum = projection.months.reduce((total, month) => total.plus(month.totalMonthly), new Decimal(0));
  assert.equal(projection.totalPeriod, decimalString(sum));
});

test("regime Sem DEMO calcula itens de serviço com BDI e tributos", () => {
  const scenario: ServicePlanInput = {
    calculationId: "sem-demo-1",
    referenceDate: "2026-01-01",
    taxProfile: { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" },
    contract: { municipalityId: "BR-TEST", issRate: "0.05", durationMonths: 12, workingDaysPerMonth: "22" },
    parameters: baseParameters,
    items: [
      { id: "i1", code: "HT-ELET", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "120.00" },
      { id: "i2", code: "M2-PINT", description: "Pintura por m²", unit: "M2", monthlyQuantity: "100", directUnitCost: "15.50" },
    ],
  };
  const result = calculateServicePlan(scenario);
  assert.notEqual(result.status, "INVALID");
  assert.equal(result.directSubtotal, "6350.00");
  const m6 = result.modules.find((item) => item.code === "M6")!;
  assert.equal(m6.rubrics.find((row) => row.code === "M6_TAX_IN_ISS")!.rate, "0.05");
  assert.equal(m6.rubrics.find((row) => row.code === "M6_TAX_IN_PIS")!.rate, "0.0065");
  assert.ok(new Decimal(result.totalMonthly).gt(new Decimal("6350").times("1.03").times("1.06")));
  const invalido = calculateServicePlan({ ...scenario, items: [] });
  assert.equal(invalido.status, "INVALID");
  assert.ok(invalido.validationErrors.some((error) => error.code === "SERVICE_ITEMS_REQUIRED"));
});

function serviceScenario(): ServicePlanInput {
  return {
    calculationId: "sem-demo-1",
    referenceDate: "2026-01-01",
    taxProfile: { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" },
    contract: { municipalityId: "BR-TEST", issRate: "0.05", durationMonths: 12, workingDaysPerMonth: "22" },
    parameters: baseParameters,
    items: [
      { id: "i1", code: "HT-ELET", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "120.00" },
      { id: "i2", code: "M2-PINT", description: "Pintura por m²", unit: "M2", monthlyQuantity: "100", directUnitCost: "15.50" },
    ],
  };
}

test("reajuste dos itens Sem DEMO incide no custo direto e exige 12 meses", () => {
  const scenario = serviceScenario();
  const result = calculateServiceReadjustment(scenario, {
    indexName: "IPCA", indexRate: "0.05", baseDate: "2026-01-01", applicationDate: "2027-01-01", retroactiveMonths: 2,
  });
  assert.equal(result.monthsBetween, 12);
  assert.equal(result.items[0]!.adjustedUnitCost, "126.00");
  assert.equal(result.items[1]!.adjustedUnitCost, "16.28");
  assert.ok(new Decimal(result.monthlyDifference).gt(0));
  assert.equal(result.retroactiveDifference, decimalString(new Decimal(result.monthlyDifference).times(2)));
  assert.ok(result.warnings.some((warning) => warning.code === "READJUSTMENT_SERVICE_DIRECT_COSTS"));
  assert.throws(() => calculateServiceReadjustment(scenario, {
    indexName: "IPCA", indexRate: "0.05", baseDate: "2026-01-01", applicationDate: "2026-12-01",
  }), /READJUSTMENT_INTERVAL_BELOW_12_MONTHS/);
});

test("reequilíbrio dos itens Sem DEMO quantifica a variação e alerta sobre comprovação", () => {
  const scenario = serviceScenario();
  const result = calculateServiceReequilibrium(scenario, { variation: "0.1", retroactiveMonths: 3 });
  assert.equal(result.items[1]!.adjustedUnitCost, "17.05");
  assert.ok(new Decimal(result.monthlyDifference).gt(0));
  assert.ok(result.warnings.some((warning) => warning.code === "REEQUILIBRIUM_JUSTIFICATION_MISSING"));
  assert.ok(result.warnings.some((warning) => warning.code === "REEQUILIBRIUM_REQUIRES_EVIDENCE"));
  assert.throws(() => calculateServiceReequilibrium(scenario, { variation: "-1.5" }), /REEQUILIBRIUM_VARIATION_INVALID/);
});

test("renovação dos itens Sem DEMO projeta anos com índice anual e sem provisões", () => {
  const scenario = serviceScenario();
  const result = projectServiceRenewal(scenario, { extensionMonths: 18, indexName: "IPCA", indexRate: "0.05" });
  assert.equal(result.years.length, 2);
  assert.equal(result.years[0]!.year, 2);
  assert.equal(result.years[0]!.months, 12);
  assert.equal(result.years[1]!.months, 6);
  const base = new Decimal(calculateServicePlan(scenario).totalMonthly);
  assert.equal(result.years[0]!.monthlyTotal, decimalString(base.times("1.05")));
  assert.equal(result.years[1]!.monthlyTotal, decimalString(base.times("1.05").times("1.05")));
  assert.ok(result.warnings.some((warning) => warning.code === "RENEWAL_SERVICE_NO_PROVISIONS"));
  const semIndice = projectServiceRenewal(scenario, { extensionMonths: 12 });
  assert.ok(semIndice.warnings.some((warning) => warning.code === "RENEWAL_SERVICE_WITHOUT_INDEX"));
  assert.throws(() => projectServiceRenewal(scenario, { extensionMonths: 200 }), /RENEWAL_EXTENSION_INVALID/);
});

test("cronograma oficial CBS/IBS fixa 2026 e 2027 e lista oito anos com base legal", () => {
  const schedule = listTaxTransitionSchedule();
  assert.equal(schedule.length, 8);
  assert.deepEqual(schedule.map((rule) => rule.year), [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033]);
  assert.ok(schedule.every((rule) => rule.legalBasis.trim().length > 0));
  assert.ok(schedule.every((rule) => rule.note.trim().length > 0));
  const [y2026, y2027, y2028] = schedule;
  assert.equal(y2026!.cbsRate, "0.009");
  assert.equal(y2026!.ibsRate, "0.001");
  assert.equal(y2026!.confirmed, true);
  assert.equal(y2026!.pisCofinsExtinto, false);
  assert.equal(y2027!.cbsRate, "0.104");
  assert.equal(y2027!.ibsRate, "0.001");
  assert.equal(y2027!.confirmed, true);
  assert.equal(y2027!.pisCofinsExtinto, true);
  assert.equal(y2028!.cbsRate, null);
  assert.equal(y2028!.ibsRate, "0.001");
  assert.equal(y2028!.confirmed, false);
  assert.deepEqual(schedule.slice(3, 7).map((rule) => rule.ibsReferenceCoefficient), ["0.10", "0.20", "0.30", "0.40"]);
  assert.deepEqual(schedule.slice(3, 7).map((rule) => rule.issRemainingFactor), ["0.90", "0.80", "0.70", "0.60"]);
  assert.equal(schedule[7]!.ibsReferenceCoefficient, "1");
  assert.equal(schedule[7]!.issRemainingFactor, "0");
});

test("resolve 2026 e 2027 sem referência e alerta que são os únicos anos fixados", () => {
  const fixed2026 = getTaxTransitionYearRule(2026);
  assert.equal(fixed2026.resolvable, true);
  assert.equal(fixed2026.cbsRate, "0.009");
  assert.equal(fixed2026.ibsRate, "0.001");
  const fixed2027 = getTaxTransitionYearRule(2027);
  assert.equal(fixed2027.resolvable, true);
  assert.equal(fixed2027.cbsRate, "0.104");
  assert.equal(fixed2027.ibsRate, "0.001");
  assert.ok(fixed2027.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_FIXED_YEAR_ONLY"));
  assert.ok(fixed2027.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_NOT_HOMOLOGATED"));
  const edited2027 = getTaxTransitionYearRule(2027, { cbsReferenceRate: "0.105" });
  assert.equal(edited2027.cbsRate, "0.104");
  const adi2027 = getTaxTransitionYearRule(2027, { cbsReferenceRate: "0.10" });
  assert.equal(adi2027.cbsRate, "0.099");
  assert.ok(adi2027.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_2027_REFERENCE_OVERRIDE"));
});

test("resolve 2028 pendente sem referência com resolvable false e com referência aplica -0,1 p.p.", () => {
  const pending = getTaxTransitionYearRule(2028);
  assert.equal(pending.resolvable, false);
  assert.equal(pending.cbsRate, null);
  assert.equal(pending.ibsRate, "0.001");
  assert.ok(pending.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_REFERENCE_PENDING"));
  assert.ok(pending.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_PENDING_SINCE_2028"));
  const resolved = getTaxTransitionYearRule(2028, { cbsReferenceRate: "0.11" });
  assert.equal(resolved.resolvable, true);
  assert.equal(resolved.cbsRate, "0.109");
  assert.equal(resolved.ibsRate, "0.001");
});

test("aplica coeficiente do IBS em 2029..2032 e 100% em 2033 com referências informadas", () => {
  const y2029 = getTaxTransitionYearRule(2029, { cbsReferenceRate: "0.12", ibsReferenceRate: "0.187" });
  assert.equal(y2029.resolvable, true);
  assert.equal(y2029.cbsRate, "0.12");
  assert.equal(new Decimal(y2029.ibsRate!).toString(), new Decimal("0.187").times("0.10").toString());
  assert.equal(y2029.ibsReferenceCoefficient, "0.10");
  assert.equal(y2029.issRemainingFactor, "0.90");
  const y2032 = getTaxTransitionYearRule(2032, { cbsReferenceRate: "0.12", ibsReferenceRate: "0.20" });
  assert.equal(new Decimal(y2032.ibsRate!).toString(), new Decimal("0.20").times("0.40").toString());
  const y2033 = getTaxTransitionYearRule(2033, { cbsReferenceRate: "0.15", ibsReferenceRate: "0.187" });
  assert.equal(y2033.resolvable, true);
  assert.equal(y2033.ibsRate, "0.187");
  assert.equal(y2033.cbsRate, "0.15");
  assert.equal(y2033.issRemainingFactor, "0");
});

test("ano pendente sem referência não lança e year fora da faixa ou referência inválida lançam", () => {
  const pending = getTaxTransitionYearRule(2030);
  assert.equal(pending.resolvable, false);
  assert.equal(pending.cbsRate, null);
  assert.equal(pending.ibsRate, null);
  assert.equal(pending.cbsPending, true);
  assert.equal(pending.ibsPending, true);
  assert.ok(pending.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_PENDING_SINCE_2028"));
  const onlyCbs = getTaxTransitionYearRule(2031, { cbsReferenceRate: "0.12" });
  assert.equal(onlyCbs.resolvable, false);
  assert.equal(onlyCbs.cbsRate, "0.12");
  assert.equal(onlyCbs.ibsRate, null);
  assert.throws(() => getTaxTransitionYearRule(2025), /TAX_CALENDAR_YEAR_OUT_OF_RANGE/);
  assert.throws(() => getTaxTransitionYearRule(2034), /TAX_CALENDAR_YEAR_OUT_OF_RANGE/);
  assert.throws(() => getTaxTransitionYearRule(2029, { ibsReferenceRate: "1.5" }), /TAX_CALENDAR_IBS_REFERENCE_INVALID/);
  assert.throws(() => getTaxTransitionYearRule(2029, { cbsReferenceRate: "-0.1" }), /TAX_CALENDAR_CBS_REFERENCE_INVALID/);
});

test("projeção plurianual aplica 0,010 em 2026 e 0,105 em 2027 mês a mês (Cenário 5)", () => {
  const scenario = input({ contract: { ...input().contract, durationMonths: 24 } });
  const projection = projectTaxScheduleByCompetence(scenario);
  assert.equal(projection.totalMonths, 24);
  assert.equal(projection.months.length, 24);
  const y2026 = projection.months.filter((month) => month.year === 2026);
  const y2027 = projection.months.filter((month) => month.year === 2027);
  assert.equal(y2026.length, 12);
  assert.equal(y2027.length, 12);
  assert.ok(y2026.every((month) => new Decimal(month.combinedRate!).eq("0.010")));
  assert.ok(y2027.every((month) => new Decimal(month.combinedRate!).eq("0.105")));
  assert.ok(y2026.every((month) => month.cbsRate === "0.009" && month.ibsRate === "0.001"));
  assert.ok(y2027.every((month) => month.cbsRate === "0.104" && month.ibsRate === "0.001"));
  assert.equal(projection.years.length, 2);
  assert.equal(projection.years[0]!.year, 2026);
  assert.equal(projection.years[1]!.year, 2027);
  assert.ok(projection.years.every((year) => year.resolvable && !year.pending));
  assert.ok(new Decimal(projection.years[1]!.simulatedMonthly!).gt(projection.years[1]!.currentMonthly));
  assert.equal(projection.pendingMonths, 0);
});

test("projeção em ano pendente marca meses sem alíquota e acumula warnings sem lançar", () => {
  const scenario = input({ referenceDate: "2029-01-01", contract: { ...input().contract, durationMonths: 12 } });
  const projection = projectTaxScheduleByCompetence(scenario);
  assert.equal(projection.pendingMonths, 12);
  assert.deepEqual(projection.pendingYears, [2029]);
  assert.equal(projection.simulatedPeriodTotal, null);
  assert.equal(projection.periodDifference, null);
  assert.ok(projection.months.every((month) => month.pending && month.combinedRate === null && month.simulatedMonthly === null && month.cbsRate === null && month.ibsRate === null));
  assert.ok(projection.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_REFERENCE_PENDING"));
  assert.ok(projection.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_PENDING_SINCE_2028"));
  assert.ok(projection.warnings.some((warning) => warning.code === "TAX_TRANSITION_CALENDAR_NOT_HOMOLOGATED"));
});

test("referência de IBS de 2029 aplica coeficiente de 10% e referência de CBS resolve a pendência", () => {
  const scenario = input({ referenceDate: "2029-01-01", contract: { ...input().contract, durationMonths: 12 } });
  const pending = projectTaxScheduleByCompetence(scenario);
  assert.equal(pending.pendingMonths, 12);
  const onlyIbs = projectTaxScheduleByCompetence(scenario, { ibsReferenceRate: "0.18" });
  assert.ok(onlyIbs.pendingMonths > 0);
  assert.equal(onlyIbs.pendingMonths, pending.pendingMonths);
  const resolved = projectTaxScheduleByCompetence(scenario, { cbsReferenceRate: "0.12", ibsReferenceRate: "0.18" });
  assert.equal(resolved.pendingMonths, 0);
  assert.ok(resolved.pendingMonths < pending.pendingMonths);
  const y2029 = resolved.years[0]!;
  assert.equal(y2029.resolvable, true);
  assert.ok(new Decimal(y2029.cbsRate!).eq("0.12"));
  assert.ok(new Decimal(y2029.ibsRate!).eq("0.018"));
  assert.ok(new Decimal(y2029.combinedRate!).eq("0.138"));
  assert.ok(y2029.simulatedMonthly !== null && y2029.simulatedPeriodTotal !== null);
  assert.equal(resolved.months[0]!.combinedRate, y2029.combinedRate);
});

test("variesByCompetence sinaliza mudança entre anos e permanece false em vigência só de 2026", () => {
  const plurianual = projectTaxScheduleByCompetence(input({ contract: { ...input().contract, durationMonths: 24 } }));
  assert.equal(plurianual.variesByCompetence, true);
  const anual = projectTaxScheduleByCompetence(input({ contract: { ...input().contract, durationMonths: 12 } }));
  assert.equal(anual.variesByCompetence, false);
});

test("projeção plurianual valida months e referências informadas", () => {
  const scenario = input();
  assert.throws(() => projectTaxScheduleByCompetence(scenario, { months: 0 }), /TAX_PROJECTION_MONTHS_INVALID/);
  assert.throws(() => projectTaxScheduleByCompetence(scenario, { months: -3 }), /TAX_PROJECTION_MONTHS_INVALID/);
  assert.throws(() => projectTaxScheduleByCompetence(scenario, { months: 361 }), /TAX_PROJECTION_MONTHS_INVALID/);
  assert.throws(() => projectTaxScheduleByCompetence(scenario, { months: 12.5 }), /TAX_PROJECTION_MONTHS_INVALID/);
  assert.throws(() => projectTaxScheduleByCompetence(scenario, { cbsReferenceRate: "1.2" }), /TAX_PROJECTION_CBS_REFERENCE_INVALID/);
  assert.throws(() => projectTaxScheduleByCompetence(scenario, { ibsReferenceRate: "-0.1" }), /TAX_PROJECTION_IBS_REFERENCE_INVALID/);
});
