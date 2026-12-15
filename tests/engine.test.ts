import test from "node:test";
import assert from "node:assert/strict";
import { calculate, calculateLinkedAccount, calculateReadjustment, calculateRepactuation, calculateSemDemo, decimalString, projectRenewal, simulateTaxTransition, Decimal } from "../src/engine/index.js";
import type { CalculationInput, LegalParameter, TaxProfile } from "../src/engine/types.js";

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

test("limita a participação no VT ao custo mensal efetivo", () => {
  const result = calculate(input({
    posts: [{
      ...input().posts[0]!,
      salaryBase: "5000.00",
      benefits: { transportFare: "4.54", transportTripsPerDay: 2, foodAllowance: "0", employeeCoparticipation: "0" },
    }],
  }));
  assert.equal(result.status, "VALID");
  assert.ok(!result.warnings.some((warning) => warning.code === "VT_NET_VALUE_CLAMPED_TO_ZERO"));
  const benefits = result.contracts[0]!.posts[0]!.modules.find((module) => module.code === "M2.3")!;
  const net = benefits.rubrics.find((rubric) => rubric.code === "M23_VT_NET");
  assert.equal(net?.value, "0.00");
  assert.equal(benefits.total, "0.00");
});

test("calcula VT com múltiplos modais e coparticipação percentual de VA", () => {
  const result = calculate(input({
    posts: [{ ...input().posts[0]!, benefits: {
      transportFare: "0", transportTripsPerDay: 0, foodAllowance: "200", employeeCoparticipation: "0",
      employeeCoparticipationMode: "PERCENT", employeeCoparticipationRate: "0.10",
      transportModes: [
        { id: "bus", mode: "Ônibus", fare: "3", tripsPerDay: 2 },
        { id: "metro", mode: "Metrô", fare: "4", tripsPerDay: 1 },
      ],
    } }],
  }));
  const module = result.contracts[0]!.posts[0]!.modules.find((entry) => entry.code === "M2.3")!;
  assert.equal(module.rubrics.find((entry) => entry.code === "M23_VT_GROSS")?.value, "220.00");
  assert.equal(module.rubrics.find((entry) => entry.code === "M23_VT_DISCOUNT")?.value, "60.00");
  assert.equal(module.rubrics.find((entry) => entry.code === "M23_VT_NET")?.value, "160.00");
  assert.equal(module.rubrics.find((entry) => entry.code === "M23_FOOD")?.value, "180.00");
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

test("simula reajuste apenas sobre o preço consolidado quando a base é explicitamente selecionada", () => {
  const scenario = input({ globalInputs: [
    { id: "material", category: "MATERIAIS", quantity: "2", unitValue: "100", priceSource: "fixture" },
  ] });
  const base = calculate(scenario);
  const unresolved = calculateReadjustment(scenario, { indexRate: "0.045", retroactiveMonths: 2 }, base);
  assert.equal(unresolved.adjustedMonthlyTotal, base.contracts[0]!.totalMonthly);
  assert.ok(unresolved.warnings.some((warning) => warning.code === "READJUSTMENT_BASE_UNSPECIFIED"));

  const result = calculateReadjustment(scenario, { indexRate: "0.045", retroactiveMonths: 2, base: "CONTRACT_TOTAL" }, base);
  assert.equal(result.currentMonthlyTotal, base.contracts[0]!.totalMonthly);
  assert.equal(result.adjustedMonthlyTotal, decimalString(new Decimal(result.currentMonthlyTotal).times("1.045")));
  assert.equal(result.annualDifference, decimalString(new Decimal(result.monthlyDifference).times(12)));
  assert.equal(result.retroactiveDifference, decimalString(new Decimal(result.monthlyDifference).times(2)));
  assert.ok(result.warnings.some((warning) => warning.code === "READJUSTMENT_INDEX_PREMISE"));
  assert.equal(result.currentResult, base);
  assert.throws(() => calculateReadjustment(scenario, { indexRate: "-1", base: "CONTRACT_TOTAL" }, base), /READJUSTMENT_INDEX_RATE_INVALID/);
});

test("calcula modo SEM_DEMO apenas por unidade e quantidade informadas, sem inventar BDI", () => {
  const result = calculateSemDemo({
    regime: "SEM_DEMO",
    calculationId: "service-unit",
    referenceDate: "2026-01-01",
    durationMonths: 10,
    items: [
      { id: "hour", description: "Hora técnica", unit: "hora", monthlyQuantity: "12.5", unitPrice: "80.00", priceSource: "cotação" },
      { id: "call", description: "Chamado", unit: "unidade", monthlyQuantity: 2, unitPrice: 45 },
    ],
  });
  assert.equal(result.status, "VALID_WITH_WARNINGS");
  assert.equal(result.directMonthlyTotal, "1090.00");
  assert.equal(result.monthlyTotal, "1090.00");
  assert.equal(result.contractTotal, "10900.00");
  assert.equal(result.items[0]!.monthlyQuantity, "12.5");
  assert.ok(result.warnings.some((warning) => warning.code === "SEM_DEMO_DIRECT_COMPOSITION_ONLY"));
  assert.ok(result.warnings.some((warning) => warning.code === "SERVICE_ITEM_WITHOUT_PRICE_SOURCE" && warning.entityId === "call"));

  const invalid = calculateSemDemo({
    regime: "SEM_DEMO", calculationId: "empty", referenceDate: "2026-01-01", durationMonths: 12, items: [],
  });
  assert.equal(invalid.status, "INVALID");
  assert.ok(invalid.validationErrors.some((error) => error.code === "SERVICE_ITEMS_REQUIRED"));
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
