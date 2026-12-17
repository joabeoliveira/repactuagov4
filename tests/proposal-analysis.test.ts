import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", source: "export default {};", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { calculate, Decimal } = await import("../dist/src/engine/index.js");
const {
  analyzeProposal,
  buildDiligenceDraft,
  createProposalBaselineFromResult,
} = await import("../src/engine/proposal-analysis");
const { createDemoInput } = await import("../src/app/demo-input");
const { formatCurrency } = await import("../src/app/currency-input");
const { ProposalAnalysisPanel } = await import("../src/app/proposal-analysis-panel");

function buildReferenceFixture() {
  const input = createDemoInput();
  const post = input.posts[0]!;
  post.quantity = "2";
  post.salaryBase = "1850.00";
  post.benefits.transportFare = "5.20";
  post.benefits.foodAllowance = "620.00";
  post.inputs = [
    {
      id: "ins-uniforme",
      code: "UNI-01",
      label: "Conjunto de uniforme",
      category: "UNIFORMES",
      allocation: "EMPLOYEE",
      quantity: "2",
      unitValue: "180.00",
      replacementFrequencyMonths: "12",
      priceSource: "Pesquisa de mercado",
    },
    {
      id: "ins-material",
      code: "MAT-01",
      label: "Saneantes e materiais de limpeza",
      category: "MATERIAIS",
      allocation: "POST",
      quantity: "1",
      unitValue: "240.00",
      priceSource: "Pesquisa de mercado",
    },
  ];
  const result = calculate(input);
  assert.ok(result.contracts[0], "resultado de referência deve conter contrato calculado");
  assert.ok(new Decimal(result.contracts[0].totalMonthly).gt(0), "total mensal deve ser positivo");
  return { input, result };
}

test("proposta equilibrada (-5%) fica conforme e não exige diligência", () => {
  const { input, result } = buildReferenceFixture();
  const entries = createProposalBaselineFromResult(input, result, 5);

  const analysis = analyzeProposal(input, result, entries, {
    bidderName: "Serviços Alfa Ltda.",
    cnpj: "12.345.678/0001-90",
  });

  assert.equal(analysis.overallStatus, "CONFORME");
  assert.equal(analysis.requiresDiligence, false);
  assert.equal(analysis.findings.length, 0);
  assert.equal(analysis.inexequibilityThresholdPercent, 75);
  assert.ok(new Decimal(analysis.discountPercent).minus(5).abs().lte("0.05"));
  assert.ok(new Decimal(analysis.proposalMonthlyTotal).lt(analysis.referenceMonthlyTotal));
  assert.ok(new Decimal(analysis.proposalMonthlyTotal).gt(analysis.inexequibilityLimitMonthly));
});

test("proposta acima da referência sinaliza ABOVE_REFERENCE com desconto negativo", () => {
  const { input, result } = buildReferenceFixture();
  const baseline = createProposalBaselineFromResult(input, result, 0);
  const inflated = baseline.map((entry) => ({
    ...entry,
    monthlyTotal: new Decimal(entry.monthlyTotal).times("1.08").toFixed(2),
  }));

  const analysis = analyzeProposal(input, result, inflated, {
    bidderName: "Beta Facilities S.A.",
  });

  assert.equal(analysis.overallStatus, "ACIMA_REFERENCIA");
  assert.ok(new Decimal(analysis.discountPercent).isNegative());
  const finding = analysis.findings.find((item) => item.code === "ABOVE_REFERENCE");
  assert.ok(finding, "deve sinalizar ABOVE_REFERENCE");
  assert.equal(finding.severity, "CRITICAL");
});

test("proposta abaixo de 75% com salário inferior, encargos baixos, margem zerada e insumos baixos aciona todos os achados", () => {
  const { input, result } = buildReferenceFixture();
  const baseline = createProposalBaselineFromResult(input, result, 28);
  const aggressive = baseline.map((entry) => ({
    ...entry,
    salaryBase: new Decimal(entry.salaryBase).minus(150).toFixed(2),
    module22Total: new Decimal(entry.module22Total).times("0.70").toFixed(2),
    module5Total: new Decimal(entry.module5Total).times("0.40").toFixed(2),
    indirectAndProfitTotal: "0.00",
  }));

  const analysis = analyzeProposal(input, result, aggressive, {
    bidderName: "Gama Terceirização Ltda.",
    cnpj: "98.765.432/0001-10",
    inexequibilityThresholdPercent: 75,
  });

  assert.equal(analysis.overallStatus, "DILIGENCIA_RECOMENDADA");
  assert.equal(analysis.requiresDiligence, true);

  const codes = new Set(analysis.findings.map((item) => item.code));
  assert.ok(codes.has("BELOW_INEXEQUIBILITY_THRESHOLD"));
  assert.ok(codes.has("SALARY_BELOW_REFERENCE"));
  assert.ok(codes.has("CHARGES_BELOW_EXPECTED"));
  assert.ok(codes.has("ZERO_OR_NEGATIVE_MARGIN"));
  if (new Decimal(analysis.posts[0]?.referenceModule5 ?? "0").gt(0)) {
    assert.ok(codes.has("INPUTS_BELOW_EXPECTED"));
  }

  const inexFinding = analysis.findings.find(
    (item) => item.code === "BELOW_INEXEQUIBILITY_THRESHOLD",
  );
  assert.ok(inexFinding);
  assert.match(inexFinding.detail, /vedada a desclassificação automática/i);
  assert.match(inexFinding.legalBasis ?? "", /Súmula TCU nº 262/);
});

test("buildDiligenceDraft gera minuta formal com Súmula TCU 262, art. 59 § 2º e achados", () => {
  const { input, result } = buildReferenceFixture();
  const aggressive = createProposalBaselineFromResult(input, result, 30).map((entry) => ({
    ...entry,
    salaryBase: new Decimal(entry.salaryBase).minus(100).toFixed(2),
    indirectAndProfitTotal: "0.00",
  }));

  const analysis = analyzeProposal(input, result, aggressive, {
    bidderName: "Delta Conservação Ltda.",
    cnpj: "11.222.333/0001-44",
  });

  const draft = buildDiligenceDraft(analysis, {
    bidderName: "Delta Conservação Ltda.",
    cnpj: "11.222.333/0001-44",
    referenceDate: input.referenceDate,
    organizationName: "Tribunal Regional Modelo",
  });

  assert.match(draft, /MINUTA DE DILIGÊNCIA/);
  assert.match(draft, /Tribunal Regional Modelo/);
  assert.match(draft, /Delta Conservação Ltda\./);
  assert.match(draft, /11\.222\.333\/0001-44/);
  assert.match(draft, /Súmula TCU nº 262/);
  assert.match(draft, /art\. 59, inciso III e § 2º, da Lei nº 14\.133\/2021/i);
  assert.match(draft, /2 \(dois\) dias úteis/);
  assert.match(draft, /Indício de inexequibilidade/i);
  assert.match(draft, /Salário-base abaixo da referência/i);
  assert.match(draft, /Custos indiretos e lucro zerados ou negativos/i);
});

test("SSR do ProposalAnalysisPanel renderiza estrutura padrão, KPIs, tabela e minuta de diligência", () => {
  const { input, result } = buildReferenceFixture();
  const html = renderToStaticMarkup(
    createElement(ProposalAnalysisPanel, {
      input,
      result,
      organizationName: "Secretaria de Administração Modelo",
      formatCurrency,
    }),
  );

  assert.match(html, /JULGAMENTO E EXEQUIBILIDADE · RF04/);
  assert.match(html, /Análise de propostas de licitantes/);
  assert.match(html, /Súmula TCU nº 262/);
  assert.match(html, /Preencher com referência \(-5%\)/);
  assert.match(html, /Simular proposta agressiva \(-28%\)/);
  assert.match(html, /Igualar à referência/);
  assert.match(html, /Referência \/ mês/);
  assert.match(html, /Proposta \/ mês/);
  assert.match(html, /Patamar 75% \/ mês/);
  assert.match(html, /Minuta de Diligência \(Súmula TCU nº 262\)/);
  assert.match(html, /Copiar minuta/);
  assert.match(html, /Secretaria de Administração Modelo/);
  assert.match(html, /R\$\s+\d{1,3}(\.\d{3})*,\d{2}/);
});
