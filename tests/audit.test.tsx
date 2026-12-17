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

const { AuditPanel } = await import("../src/app/audit-panel");
const { AccessShell } = await import("../src/app/access-shell");
const { ContractTools } = await import("../src/app/contract-tools");
const { ServicePlanPlanner } = await import("../src/app/service-plan-planner");
const { AnalyticsPanel } = await import("../src/app/analytics-panel");
const { createDemoInput } = await import("../src/app/demo-input");
const { rubricRateNotes } = await import("../src/app/module-rates");
const { calculate, calculateLinkedAccount, calculateReadjustment, calculateReequilibrium, calculateRepactuation, projectRenewal, simulateTaxTransition } = await import("../src/engine/index");
const { createTaxProfileDrafts, updateProfileRate } = await import("../src/app/tax-profiles");
const { default: Home, PlanilhaGovWorkspace } = await import("../src/app/page");
const { describeCoverage, updatePostSchedule } = await import("../src/app/coverage");
const { currencyFromDigits, formatCurrency, parsePastedCurrency } = await import("../src/app/currency-input");
import type { CalculationResult, Warning } from "../src/engine/types";

const warning: Warning = { code: "PARAMETER_NOT_HOMOLOGATED", severity: "WARNING", message: "Parâmetro INSS não está homologado." };
const key = JSON.stringify([warning.code, warning.severity, "", warning.message]);
const result: CalculationResult = {
  calculationId: "test", engineVersion: "test", parameterSnapshotId: "test",
  status: "VALID_WITH_WARNINGS", contracts: [], warnings: [warning, warning],
  validationErrors: [], calculationTrace: [],
};
const input = createDemoInput();

test("formata valores monetários digitados sem perder centavos ou separadores", () => {
  for (const [digits, expected, formatted] of [
    ["", "0.00", "R$ 0,00"],
    ["5", "0.05", "R$ 0,05"],
    ["123456", "1234.56", "R$ 1.234,56"],
    ["0000010", "0.10", "R$ 0,10"],
  ] as const) {
    assert.equal(currencyFromDigits(digits), expected);
    assert.equal(formatCurrency(expected), formatted);
  }
});

test("aceita colagem de reais no padrão brasileiro e rejeita valores ambíguos ou inválidos", () => {
  assert.equal(parsePastedCurrency("R$ 1.234,56"), "1234.56");
  assert.equal(parsePastedCurrency("1234,5"), "1234.50");
  assert.equal(parsePastedCurrency("1234"), "1234.00");
  for (const value of ["-10,00", "12,345", "1.23", "abc", ""]) {
    assert.equal(parsePastedCurrency(value), null);
  }
});
const render = (overrides: Partial<Parameters<typeof AuditPanel>[0]> = {}) => renderToStaticMarkup(
  <AuditPanel input={input} result={result} notes={{}} onNoteChange={() => {}} onGoToStep={() => {}} {...overrides} />,
);

test("agrupa alertas idênticos e identifica observação que precisa de revisão", () => {
  const html = render({ notes: { [key]: { warning, text: "Revisar cálculo", scenario: "outro cenário" } } });
  assert.match(html, /2 ocorrências/);
  assert.match(html, /Revisar cálculo/);
  assert.match(html, /Revisão pendente/);
  assert.match(html, /O cenário mudou desde a última edição/);
});

test("cálculo inválido não é apresentado como conferência aprovada", () => {
  const html = render({ result: { ...result, status: "INVALID", warnings: [], validationErrors: [{ code: "ERROR", message: "Corrija os dados." }] } });
  assert.match(html, /Corrija os dados/);
  assert.match(html, /verificações podem não ter sido executadas/);
  assert.doesNotMatch(html, /Nenhum alerta foi emitido nas verificações implementadas/);
});

test("mantém justificativas de alertas ausentes para consulta", () => {
  const html = render({
    result: { ...result, status: "VALID", warnings: [] },
    notes: { [key]: { warning, text: "Motivo anterior", scenario: JSON.stringify(input) } },
  });
  assert.match(html, /Justificativas de alertas ausentes do resultado/);
  assert.match(html, /Motivo anterior/);
  assert.match(html, /não significa aprovação ou conformidade/);
});

test("apresenta percentuais reais por posto sem atribuí-los a itens sem taxa", () => {
  const first = createDemoInput().posts[0]!;
  const scenario = {
    ...createDemoInput(),
    posts: [
      { ...first, allowances: { ...first.allowances, dangerRate: "0.1" } },
      { ...first, id: "outro", allowances: { ...first.allowances, dangerRate: "0.2" } },
    ],
  };
  const contract = calculate(scenario).contracts[0]!;
  assert.deepEqual(rubricRateNotes(contract.posts, scenario.posts, "M1", "M1_DANGER"), [
    "Posto 1: Percentual: 10,00%",
    "Posto 2: Percentual: 20,00%",
  ]);
  assert.deepEqual(rubricRateNotes(contract.posts, scenario.posts, "M1", "M1_SALARY_BASE"), []);
  assert.deepEqual(rubricRateNotes(contract.posts, scenario.posts, "M2.2", "M22_INSS"), ["Percentual: 20,00%"]);
});

test("identifica parâmetro de reposição desativado mesmo com base zerada", () => {
  const demo = createDemoInput();
  const first = demo.posts[0]!;
  const scenario = {
    ...demo,
    posts: [
      first,
      { ...first, id: "outro", replacement: { ...first.replacement, intradaySubstitute: true } },
    ],
  };
  const contract = calculate(scenario).contracts[0]!;
  const notes = rubricRateNotes(contract.posts, scenario.posts, "M4", "M4_INTRADAY");
  assert.match(notes[0]!, /^Posto 1: Desativado · parâmetro [\d,]+%$/);
  assert.match(notes[1]!, /^Posto 2: Percentual: [\d,]+%$/);
});

test("inicia perfis disponíveis com referências editáveis e distingue o lucro real", () => {
  const profiles = createTaxProfileDrafts();
  assert.deepEqual(profiles.LUCRO_PRESUMIDO, { type: "LUCRO_PRESUMIDO", pis: "0.0065", cofins: "0.03" });
  assert.deepEqual(updateProfileRate(profiles.LUCRO_REAL, "pis", "0.012"), {
    type: "LUCRO_REAL", effectivePis: "0.012", effectiveCofins: "0.076",
  });
  assert.equal(createDemoInput().taxProfile.type, "LUCRO_PRESUMIDO");
  assert.deepEqual(createDemoInput().taxProfile, profiles.LUCRO_PRESUMIDO);
});

test("mantém a precisão das taxas tributárias na memória e no resumo", () => {
  const demo = createDemoInput();
  for (const [taxProfile, pis, cofins] of [
    [createTaxProfileDrafts().LUCRO_PRESUMIDO, "0,65%", "3,00%"],
    [createTaxProfileDrafts().LUCRO_REAL, "1,65%", "7,60%"],
  ] as const) {
    const scenario = { ...demo, taxProfile };
    const contract = calculate(scenario).contracts[0]!;
    assert.deepEqual(rubricRateNotes(contract.posts, scenario.posts, "M6", "M6_TAX_IN_PIS"), [`Percentual: ${pis}`]);
    assert.deepEqual(rubricRateNotes(contract.posts, scenario.posts, "M6", "M6_TAX_IN_COFINS"), [`Percentual: ${cofins}`]);
  }
});

test("permite selecionar os quatro perfis tributários, incluindo Simples e CPRB", () => {
  const html = renderToStaticMarkup(<PlanilhaGovWorkspace initialArea="pcfp" />);
  assert.match(html, /<option value="SIMPLES_ANEXO_IV">Simples Nacional · Anexo IV<\/option>/);
  assert.match(html, /<option value="DESONERADO_CPRB">Desonerado · CPRB<\/option>/);
  assert.doesNotMatch(html, /value="SIMPLES_ANEXO_IV" disabled|disabled="" value="SIMPLES_ANEXO_IV"/);
  assert.doesNotMatch(html, /value="DESONERADO_CPRB" disabled|disabled="" value="DESONERADO_CPRB"/);
});

test("página inicial exibe o Painel de entrada com caminhos rápidos", () => {
  const html = renderToStaticMarkup(<Home />);
  assert.match(html, /Começar com IA/);
  assert.match(html, /Usar um modelo pronto/);
});

test("mantem a area selecionada no menu e a planilha montada no conteudo de apoio", () => {
  const html = renderToStaticMarkup(<AccessShell activeArea="renewal" onNavigate={() => {}}><div id="planilha-em-sessao">conteudo do cenario</div></AccessShell>);
  assert.match(html, /Renova\u00e7\u00e3o \(Ano 2\+\)/);
  assert.match(html, /aria-current="page"/);
  assert.match(html, /id="planilha-em-sessao">conteudo do cenario/);
  assert.match(html, /Reajuste/);
  assert.match(html, /Reequilíbrio\/Revisão/);
  assert.doesNotMatch(html, /Em breve \u00b7 motor pr\u00f3prio pendente/);
});

test("sugere cobertura por escala e preserva ajustes manuais e escala personalizada", () => {
  const post = createDemoInput().posts[0]!;
  const daily = updatePostSchedule(post, "12X36_DIURNO", false);
  assert.equal(daily.coverageFactor, "2");
  assert.equal(updatePostSchedule(daily, "POSTO_24H", false).coverageFactor, "4");
  assert.equal(updatePostSchedule(daily, "PERSONALIZADA", false).coverageFactor, "2");
  const adjusted = { ...daily, coverageFactor: "1.5" };
  assert.equal(updatePostSchedule(adjusted, "44H_SEG_SEX", true).coverageFactor, "1.5");
  assert.equal(updatePostSchedule({ ...daily, coverageFactor: "1" }, "POSTO_24H", true).coverageFactor, "1");
});

test("mostra o total equivalente a partir da quantidade e do fator, inclusive fracionários", () => {
  assert.equal(describeCoverage("10", "1"), "10 postos × 1 por posto = 10 profissionais equivalentes no cálculo.");
  assert.equal(describeCoverage("10", "2"), "10 postos × 2 por posto = 20 profissionais equivalentes no cálculo.");
  assert.match(describeCoverage("1.5", "1.25"), /1,875 profissionais equivalentes/);
  assert.match(describeCoverage("10", "0"), /Confira a quantidade/);
});

test("confere unidade, fundamento e datas informadas para insumos com custo", () => {
  const demo = createDemoInput();
  const post = demo.posts[0]!;
  const html = render({ input: {
    ...demo,
    posts: [{ ...post, inputs: [
      { id: "sem-referencia", label: "Uniforme", quantity: "1", unitValue: "25", residualValue: "0", usefulLifeMonths: "12", priceSource: "Catálogo" },
      { id: "datas-invalidas", label: "Material", quantity: "1", unitValue: "10", residualValue: "0", usefulLifeMonths: "12", priceSource: "Fornecedor", unit: "unidade", allocationReason: "Termo de referência", sourceDate: "2026-02-30", researchedAt: "ontem" },
      { id: "sem-custo", label: "Sem valor", quantity: "1", unitValue: "0", residualValue: "0", usefulLifeMonths: "12" },
    ] }],
  } });

  assert.match(html, /Unidade do insumo não informada: Uniforme/);
  assert.match(html, /Fundamento da alocação não informado: Uniforme/);
  assert.match(html, /Data indicada pela fonte não informada: Uniforme/);
  assert.match(html, /Fonte de preço ainda não conferida: Uniforme/);
  assert.match(html, /Data indicada pela fonte inválida: Material/);
  assert.match(html, /Data de consulta inválida: Material/);
  assert.doesNotMatch(html, /Sem valor/);
  assert.match(html, /não avalia se a unidade é adequada/);
});

test("exibe categorias de conformidade para adicionais, FGTS e tributos não modelados", () => {
  const demo = createDemoInput();
  const scenario = {
    ...demo,
    parameters: [...demo.parameters,
      { id: "irpj-audit", code: "IRPJ", value: "0.15", effectiveFrom: "2020-01-01", status: "HOMOLOGATED" as const },
    ].map((parameter) => parameter.code === "MULTA_FGTS" ? { ...parameter, value: "0.05" } : parameter),
    posts: [{
      ...demo.posts[0]!,
      allowances: { ...demo.posts[0]!.allowances, dangerRate: "0.10", insalubrityRate: "0.20" },
    }],
  };
  const calculation = calculate(scenario);
  const html = render({ input: scenario, result: calculation });
  assert.ok(calculation.warnings.some((warning) => warning.code === "ADDITIONALS_CUMULATION_REQUIRES_REVIEW"));
  assert.ok(calculation.warnings.some((warning) => warning.code === "FGTS_FINE_ABOVE_TECHNICAL_CAP"));
  assert.ok(calculation.warnings.some((warning) => warning.code === "TAX_PROFILE_PARAMETER_MISMATCH"));
  assert.match(html, /Adicionais/);
  assert.match(html, /Tributação e rescisão/);
  assert.match(html, /insalubridade e periculosidade simultaneamente/);
  assert.match(html, /IRPJ não é aplicado pelo perfil/);
});

test("exibe a memória resumida da renovação quando fornecida", () => {
  const scenario = createDemoInput();
  const result = calculate(scenario);
  const renewalProjection = projectRenewal(scenario, { year: 2 }, result);
  const html = render({ input: scenario, result, renewalProjection });
  assert.match(html, /Renovação contratual · Ano 2/);
  assert.match(html, /Economia anual projetada/);
  assert.match(html, /expurgo de insumos é configurável/);
});

test("exibe o resumo e os alertas da Revisão Tributária CBS/IBS", () => {
  const demo = createDemoInput();
  const scenario = {
    ...demo,
    globalInputs: [{ id: "mat-credit", category: "MATERIAIS", quantity: "2", unitValue: "100", priceSource: "fixture" }],
  };
  const calculation = calculate(scenario);
  const projection = simulateTaxTransition(scenario, { creditableInputShare: "0.5", effectiveCreditRate: "0.2" }, calculation);
  const html = render({ input: scenario, result: calculation, taxTransitionProjection: projection });
  assert.match(html, /Revisão Tributária · Transição CBS\/IBS/);
  assert.match(html, /Variação anual/);
  assert.match(html, /Variação por posto/);
  assert.match(html, /Revisão tributária CBS\/IBS/);
  assert.match(html, /Créditos de insumos foram estimados/);
});

test("exibe o cronograma oficial CBS/IBS por ano-calendário na Revisão Tributária", () => {
  const scenario = createDemoInput();
  const calculation = calculate(scenario);
  const html = renderToStaticMarkup(
    <ContractTools
      area="tax-transition"
      input={scenario}
      result={calculation}
      taxOptions={{}}
      onTaxOptionsChange={() => {}}
      renewalOptions={{}}
      onRenewalOptionsChange={() => {}}
      repactuationDraft={{ enabled: false, retroactiveMonths: 0, inputIndex: "0", inputIndexByPost: {}, newSalaryBaseByPost: {}, newBenefitsByPost: {} }}
      onRepactuationChange={() => {}}
      readjustmentDraft={{ enabled: false, indexName: "IPCA", indexRate: "0", applicationDate: "", applyToLabor: false, retroactiveMonths: 0 }}
      onReadjustmentChange={() => {}}
      reequilibriumDraft={{ enabled: false, laborVariation: "0", benefitsVariation: "0", inputsVariation: "0", retroactiveMonths: 0, cause: "FATO_IMPREVISIVEL", justification: "" }}
      onReequilibriumChange={() => {}}
      formatCurrency={formatCurrency}
    />,
  );
  assert.match(html, /Cronograma oficial CBS\/IBS por ano-calendário/);
  assert.match(html, /Base legal/);
  assert.match(html, /Pendente \(resolução do Senado\)/);
  assert.match(html, /Referência do ano × 10%/);
  assert.match(html, /Referência do ano \(100%\)/);
  assert.match(html, /valores pendentes \(2028 em diante\) dependem de resolução do Senado Federal/);
  assert.match(html, /não homologa alíquotas nem substitui a resolução/);
  assert.match(html, /LC 214\/2025, arts\. 343, 346 e 348/);
});


test("audita as simulacoes de repactuacao e Conta-Deposito Vinculada", () => {
  const scenario = createDemoInput();
  const calculation = calculate(scenario);
  const repactuationProjection = calculateRepactuation(scenario, { newSalaryBaseByPost: { [scenario.posts[0]!.id]: "1200" }, retroactiveMonths: 2 }, calculation);
  const linkedAccountProjection = calculateLinkedAccount(scenario, calculation);
  const html = render({ input: scenario, result: calculation, repactuationProjection, linkedAccountProjection });
  assert.match(html, /Simula\u00e7\u00e3o de repactua\u00e7\u00e3o/);
  assert.match(html, /retroativo estimado/);
  assert.match(html, /Conta-Dep\u00f3sito Vinculada/);
  assert.match(html, /Composi\u00e7\u00e3o por posto/);
});

test("exibe simulacao de reajuste e de reequilibrio com memoria e alertas", () => {
  const scenario = {
    ...createDemoInput(),
    globalInputs: [{ id: "mat-1", category: "MATERIAIS", quantity: "2", unitValue: "50", priceSource: "fixture" }],
  };
  const calculation = calculate(scenario);
  const readjustmentProjection = calculateReadjustment(scenario, { indexName: "IPCA", indexRate: "0.05", applicationDate: "2027-01-01", retroactiveMonths: 1 }, calculation);
  const reequilibriumProjection = calculateReequilibrium(scenario, { variations: { labor: "0.1" }, retroactiveMonths: 2, justification: "Fato documentado" }, calculation);
  const common = {
    input: scenario, result: calculation, taxOptions: {}, onTaxOptionsChange: () => {},
    renewalOptions: {}, onRenewalOptionsChange: () => {},
    repactuationDraft: { enabled: false, retroactiveMonths: 0, inputIndex: "0", inputIndexByPost: {}, newSalaryBaseByPost: {}, newBenefitsByPost: {} },
    onRepactuationChange: () => {}, formatCurrency,
  };
  const readjustmentHtml = renderToStaticMarkup(
    <ContractTools
      {...common}
      area="readjustment"
      readjustmentDraft={{ enabled: true, indexName: "IPCA", indexRate: "5", applicationDate: "2027-01-01", applyToLabor: false, retroactiveMonths: 1 }}
      readjustmentProjection={readjustmentProjection}
      onReadjustmentChange={() => {}}
      reequilibriumDraft={{ enabled: false, laborVariation: "0", benefitsVariation: "0", inputsVariation: "0", retroactiveMonths: 0, cause: "FATO_IMPREVISIVEL", justification: "" }}
      onReequilibriumChange={() => {}}
    />,
  );
  assert.match(readjustmentHtml, /Reajuste em sentido estrito/);
  assert.match(readjustmentHtml, /Interregno apurado/);
  assert.match(readjustmentHtml, /somente aos insumos do Módulo 5/);
  const reequilibriumHtml = renderToStaticMarkup(
    <ContractTools
      {...common}
      area="rebalance"
      readjustmentDraft={{ enabled: false, indexName: "IPCA", indexRate: "0", applicationDate: "", applyToLabor: false, retroactiveMonths: 0 }}
      onReadjustmentChange={() => {}}
      reequilibriumDraft={{ enabled: true, laborVariation: "10", benefitsVariation: "0", inputsVariation: "0", retroactiveMonths: 2, cause: "FATO_IMPREVISIVEL", justification: "Fato documentado" }}
      reequilibriumProjection={reequilibriumProjection}
      onReequilibriumChange={() => {}}
    />,
  );
  assert.match(reequilibriumHtml, /Reequilíbrio econômico-financeiro/);
  assert.match(reequilibriumHtml, /Variação da mão de obra/);
  assert.match(reequilibriumHtml, /exige demonstração do fato imprevisível/);
});

test("planilha Sem DEMO carrega o modelo de manutenção predial com itens zerados", () => {
  const html = renderToStaticMarkup(<ServicePlanPlanner initialTemplateId="manutencao-predial" />);
  assert.match(html, /Hora técnica de eletricista/);
  assert.match(html, /Hora técnica de encanador/);
  assert.match(html, /Hora técnica de pedreiro/);
  assert.match(html, /Carregar modelo/);
  assert.match(html, /Baixar Excel/);
});

test("planilha Sem DEMO lista itens de serviço e aplica o BDI do Módulo 6", () => {
  const html = renderToStaticMarkup(<ServicePlanPlanner />);
  assert.match(html, /Planilha por itens de serviço/);
  assert.match(html, /Composição do custo direto/);
  assert.match(html, /R\$\s?4\.800,00/);
  assert.match(html, /Detalhar BDI \(Módulo 6\)/);
  assert.match(html, /Subtotal dos custos diretos/);
  assert.match(html, /Valor mensal estimado/);
});

test("planilha Sem DEMO oferece simulação de reajuste e reequilíbrio dos itens", () => {
  const html = renderToStaticMarkup(<ServicePlanPlanner />);
  assert.match(html, /Reajuste e reequilíbrio dos itens/);
  assert.match(html, /Simular reajuste por índice/);
  assert.match(html, /Simular reequilíbrio \/ revisão/);
  assert.match(html, /Simular renovação \/ prorrogação/);
});

test("visao analitica exibe grade dos modulos 1 a 6, filtro de posto e memoria por rubrica", () => {
  const scenario = createDemoInput();
  const calculation = calculate(scenario);
  const contract = calculation.contracts[0]!;
  const html = renderToStaticMarkup(<AnalyticsPanel input={scenario} result={calculation} />);
  assert.match(html, /Visão analítica da planilha/);
  assert.match(html, /Todos os postos/);
  assert.match(html, /LIM-44 · Servente de limpeza/);
  assert.match(html, /<label for="[^"]+">Posto<\/label>/);
  for (const title of [
    /Módulo 1 · Remuneração/,
    /Submódulo 2\.1 · 13º e férias/,
    /Submódulo 2\.2 · Encargos sociais/,
    /Submódulo 2\.3 · Benefícios/,
    /Módulo 3 · Rescisão/,
    /Módulo 4 · Reposição/,
    /Módulo 5 · Insumos/,
    /Módulo 6 · Custos indiretos, lucro e tributos/,
  ]) {
    assert.match(html, title);
  }
  assert.match(html, /M1_SALARY_BASE/);
  assert.match(html, /Salário-base/);
  assert.match(html, /Base de cálculo/);
  assert.match(html, /Taxa/);
  assert.match(html, /Total do módulo M1/);
  assert.match(html, /Total geral do contrato/);
  assert.match(html, /Memória de cálculo · M1_SALARY_BASE · Salário-base/);
  assert.match(html, /Memória \/ fórmula/);
  assert.match(html, /consolidação por posto/);
  assert.match(html, /scope="col"/);
  assert.ok(html.includes(formatCurrency(contract.totalMonthly)));
});

test("visao analitica informa calculo invalido sem renderizar tabelas", () => {
  const scenario = createDemoInput();
  const calculation = calculate(scenario);
  const invalid = {
    ...calculation,
    status: "INVALID" as const,
    contracts: [],
    validationErrors: [{ code: "ERROR", message: "Corrija os dados do contrato." }],
  };
  const html = renderToStaticMarkup(<AnalyticsPanel input={scenario} result={invalid} />);
  assert.match(html, /o cálculo está inválido/);
  assert.match(html, /Corrija os dados do contrato/);
  assert.doesNotMatch(html, /<table/);
  assert.doesNotMatch(html, /Módulo 1 · Remuneração/);
});

test("menu e breadcrumb reconhecem a area Visao analitica", () => {
  const html = renderToStaticMarkup(<AccessShell activeArea="analytics" onNavigate={() => {}}><div /></AccessShell>);
  assert.match(html, /Visão analítica/);
  assert.match(html, /Licitação/);
  assert.match(html, /aria-current="page"/);
});
