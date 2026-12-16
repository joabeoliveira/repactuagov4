import test from "node:test";
import assert from "node:assert/strict";
import { calculate, Decimal, projectRenewal } from "../src/engine/index";
import type { CalculationInput, TaxProfile } from "../src/engine/types";
import { createDemoInput } from "../src/app/demo-input";
import { buildTemplateInput, PCFP_TEMPLATES } from "../src/app/template-catalog";

/**
 * Critérios de aceite do PRD (Seção 6). Cada teste mapeia um cenário.
 * Cenários dependentes de dados oficiais (1), de rateio por competência (5) e
 * de fórmulas dinâmicas no Excel (6) permanecem como `todo` até a fonte.
 */
function scenario(overrides: Partial<CalculationInput> = {}): CalculationInput {
  const base = createDemoInput();
  const first = base.posts[0]!;
  return {
    ...base,
    posts: [{
      ...first,
      salaryBase: "1500.00",
      benefits: { ...first.benefits, transportFare: "5.00", transportTripsPerDay: 2 },
    }],
    ...overrides,
  };
}

const moduleOf = (result: ReturnType<typeof calculate>, code: string) => result.contracts[0]!.modules.find((item) => item.code === code)!;
const rubricOf = (result: ReturnType<typeof calculate>, moduleCode: string, rubricCode: string) =>
  moduleOf(result, moduleCode).rubrics.find((item) => item.code === rubricCode)!;

test("Cenário 2 — Simples Nacional Anexo IV: INSS e RAT presentes, terceiros zerados e M6 restrito a ISS e DAS", () => {
  const profile: TaxProfile = { type: "SIMPLES_ANEXO_IV", pis: "0", cofins: "0.045" };
  const result = calculate(scenario({ taxProfile: profile }));
  assert.ok(new Decimal(rubricOf(result, "M2.2", "M22_INSS").value).gt(0));
  assert.ok(new Decimal(rubricOf(result, "M2.2", "M22_RAT").value).gt(0));
  for (const code of ["M22_SALARIO_EDUCACAO", "M22_SISTEMA_S", "M22_INCRA"]) {
    assert.equal(rubricOf(result, "M2.2", code).value, "0.00");
  }
  const inside = moduleOf(result, "M6").rubrics
    .filter((row) => row.code.startsWith("M6_TAX_IN_"))
    .map((row) => row.code)
    .sort();
  assert.deepEqual(inside, ["M6_TAX_IN_DAS", "M6_TAX_IN_ISS"]);
  assert.equal(rubricOf(result, "M6", "M6_TAX_IN_DAS").rate, "0.045");
});

test("Cenário 3 — fator de cobertura da escala multiplica o custo individual", () => {
  const base = scenario();
  const post = base.posts[0]!;
  const total = (coverageFactor: string) =>
    new Decimal(calculate({ ...base, posts: [{ ...post, coverageFactor }] }).contracts[0]!.totalMonthly);
  const individual = total("1");
  // 12x36 (7 dias) equivale a 2 empregados por posto; posto 24h, a 4.
  assert.equal(total("2").toFixed(2), individual.times(2).toFixed(2));
  assert.equal(total("4").toFixed(2), individual.times(4).toFixed(2));
});

test("Cenário 4 — prorrogação após 12 meses zera o aviso prévio trabalhado e reduz o indenizado", () => {
  const base = scenario();
  const result = calculate(base);
  const projection = projectRenewal(base, { year: 2 }, result);
  assert.equal(rubricOf(projection.renewedResult, "M3", "M3_AVISO_PREVIO_TRABALHADO").value, "0.00");
  const before = new Decimal(rubricOf(result, "M3", "M3_AVISO_PREVIO_INDENIZADO").value);
  const after = new Decimal(rubricOf(projection.renewedResult, "M3", "M3_AVISO_PREVIO_INDENIZADO").value);
  assert.ok(after.lt(before));
  assert.equal(rubricOf(projection.renewedResult, "M1", "M1_SALARY_BASE").value, rubricOf(result, "M1", "M1_SALARY_BASE").value);
});

test("Cenário 8 — teto legal do vale-transporte nunca resulta negativo", () => {
  const base = scenario();
  const post = base.posts[0]!;
  const result = calculate({
    ...base,
    posts: [{ ...post, salaryBase: "10000.00", benefits: { ...post.benefits, transportFare: "1.00", transportTripsPerDay: 1 } }],
  });
  assert.equal(rubricOf(result, "M2.3", "M23_VT_NET").value, "0.00");
  assert.ok(result.warnings.some((warning) => warning.code === "VT_NET_VALUE_CLAMPED_TO_ZERO"));
});

test("Cenário 9 — modelo pré-configurado carrega estrutura DEMO com cálculo válido", () => {
  const template = PCFP_TEMPLATES.find((item) => item.id === "limpeza-conservacao")!;
  const built = buildTemplateInput(template.id);
  const result = calculate(built);
  assert.notEqual(result.status, "INVALID");
  assert.equal(built.posts.length, template.roles.length);
  assert.ok(built.posts.every((post) => (post.inputs ?? []).length === template.kit.length));
});

test.todo("Cenário 1 — fixtures demonstrativos criados (fixtures/06-limpeza-44h-demonstrativo.json e 07-vigilancia-12x36-demonstrativo.json) e validados no motor (tests/cenario1-fixtures.test.ts); falta a reprodução com parâmetros oficiais homologados dos Cadernos Técnicos (série 2019, por UF)");
test.todo("Cenário 5 — projeção mensal plurianual implementada (src/engine/tax-projection.ts: projectTaxScheduleByCompetence aplica o cronograma oficial CBS/IBS ano a ano via simulateTaxTransition; anos sem alíquota fixada ficam pendentes até a referência do Senado ser informada); falta validar com casos oficiais homologados");
test.todo("Cenário 6 — fórmulas dinâmicas gravadas no XLSX (célula com <f> e valor em cache, fullCalcOnLoad); falta validar o recálculo efetivo no Excel/LibreOffice (o LibreOffice headless deste servidor não abre nem CSV trivial)");
