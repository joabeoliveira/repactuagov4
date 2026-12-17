import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", source: "export default {};", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

import type { CalculationInput, PostInput } from "../src/engine/types.js";
import { calculate } from "../src/engine/calculator.js";
import { Decimal } from "../src/engine/decimal.js";
import {
  calculateAmendment,
  calculateFactGenerator,
  calculateMonthlyMeasurement,
} from "../src/engine/contract-management.js";

const { ContractManagementPanel, FactGeneratorSection } = await import("../src/app/contract-management-panel");
const { formatCurrency } = await import("../src/app/currency-input");

function loadMultiPostInput(): CalculationInput {
  const path = fileURLToPath(new URL("../fixtures/06-limpeza-44h-demonstrativo.json", import.meta.url));
  const fixture = JSON.parse(readFileSync(path, "utf8")) as { input: CalculationInput };
  const base = fixture.input;
  const firstPost = base.posts[0]!;

  const postA: PostInput = {
    ...firstPost,
    id: "post-servente",
    code: "SERV-44H",
    role: "Servente de limpeza",
    quantity: "4",
  };

  const postB: PostInput = {
    ...firstPost,
    id: "post-encarregado",
    code: "ENC-44H",
    role: "Encarregado de equipe",
    quantity: "4",
    salaryBase: firstPost.salaryBase,
  };

  return {
    ...base,
    posts: [postA, postB],
    globalInputs: [],
  };
}

test("calculateAmendment — acréscimo dentro do limite legal de 25% (SERVICOS_COMPRAS)", () => {
  const input = loadMultiPostInput();
  const baseResult = calculate(input);
  assert.notEqual(baseResult.status, "INVALID");

  // 8 postos idênticos no total; +1 posto equivale a +12,50% (dentro de 25%).
  const amendment = calculateAmendment(
    input,
    {
      contractType: "SERVICOS_COMPRAS",
      quantityDeltaByPost: { "post-servente": "1" },
      justification: "Ampliação do anexo administrativo.",
    },
    baseResult,
  );

  assert.equal(amendment.withinLegalLimit, true);
  assert.equal(amendment.legalLimitPercent, "25.00");
  assert.equal(amendment.additionPercent, "12.50");
  assert.equal(amendment.suppressionPercent, "0.00");
  assert.equal(amendment.suppressionTotal, "0.00");
  assert.ok(new Decimal(amendment.monthlyDifference).gt(0));
  assert.equal(
    amendment.annualDifference,
    new Decimal(amendment.monthlyDifference).times(12).toFixed(2),
  );
  assert.equal(
    amendment.posts.find((p) => p.postId === "post-servente")?.newQuantity,
    "5.00",
  );
  assert.ok(!amendment.warnings.some((w) => w.code === "AMENDMENT_JUSTIFICATION_MISSING"));
});

test("calculateAmendment — acréscimo acima de 25% excede SERVICOS_COMPRAS mas respeita REFORMA (50%)", () => {
  const input = loadMultiPostInput();
  const baseResult = calculate(input);

  // +3 postos sobre 8 equivalem a +37,50% (> 25%, <= 50%).
  const servicos = calculateAmendment(
    input,
    {
      contractType: "SERVICOS_COMPRAS",
      quantityDeltaByPost: { "post-servente": "3" },
    },
    baseResult,
  );

  assert.equal(servicos.additionPercent, "37.50");
  assert.equal(servicos.withinLegalLimit, false);
  assert.ok(servicos.warnings.some((w) => w.code === "AMENDMENT_ADDITION_EXCEEDS_LIMIT"));
  assert.ok(servicos.warnings.some((w) => w.code === "AMENDMENT_JUSTIFICATION_MISSING"));

  const reforma = calculateAmendment(
    input,
    {
      contractType: "REFORMA",
      quantityDeltaByPost: { "post-servente": "3" },
      justification: "Reforma da ala norte.",
    },
    baseResult,
  );

  assert.equal(reforma.legalLimitPercent, "50.00");
  assert.equal(reforma.withinLegalLimit, true);
  assert.ok(!reforma.warnings.some((w) => w.code === "AMENDMENT_ADDITION_EXCEEDS_LIMIT"));
});

test("calculateAmendment — veda compensação entre acréscimo e supressão (jurisprudência TCU)", () => {
  const input = loadMultiPostInput();
  const baseResult = calculate(input);

  // +3 postos em post-servente (+37,50%) e -3 postos em post-encarregado (-37,50%).
  // Saldo líquido mensal = R$ 0,00, MAS acréscimo (37,50%) e supressão (37,50%) excedem 25%.
  const amendment = calculateAmendment(
    input,
    {
      contractType: "SERVICOS_COMPRAS",
      quantityDeltaByPost: {
        "post-servente": "3",
        "post-encarregado": "-3",
      },
      justification: "Remanejamento de postos.",
    },
    baseResult,
  );

  assert.equal(amendment.monthlyDifference, "0.00");
  assert.equal(amendment.additionPercent, "37.50");
  assert.equal(amendment.suppressionPercent, "37.50");
  assert.equal(amendment.withinLegalLimit, false);
  assert.ok(amendment.warnings.some((w) => w.code === "AMENDMENT_ADDITION_EXCEEDS_LIMIT"));
  assert.ok(amendment.warnings.some((w) => w.code === "AMENDMENT_SUPPRESSION_EXCEEDS_LIMIT"));
  assert.ok(amendment.warnings.some((w) => w.code === "AMENDMENT_NO_COMPENSATION_RULE"));
});

test("calculateAmendment — limita quantidade negativa a zero e aceita novos postos", () => {
  const input = loadMultiPostInput();
  const baseResult = calculate(input);
  const templatePost = input.posts[0]!;

  const amendment = calculateAmendment(
    input,
    {
      contractType: "SERVICOS_COMPRAS",
      quantityDeltaByPost: { "post-servente": "-10" },
      newPosts: [
        {
          ...templatePost,
          id: "post-novo",
          code: "REC-44H",
          role: "Recepcionista",
          quantity: "1",
        },
      ],
    },
    baseResult,
  );

  const servente = amendment.posts.find((p) => p.postId === "post-servente");
  const novo = amendment.posts.find((p) => p.postId === "post-novo");
  assert.equal(servente?.newQuantity, "0.00");
  assert.equal(novo?.isNew, true);
  assert.equal(novo?.newQuantity, "1.00");
  assert.ok(amendment.warnings.some((w) => w.code === "AMENDMENT_NEGATIVE_QUANTITY_CLAMPED"));
});

test("calculateMonthlyMeasurement — calcula desconto por faltas e todas as faixas padrão do IMR", () => {
  const input = loadMultiPostInput();
  const baseResult = calculate(input);
  const firstPost = baseResult.contracts[0]!.posts[0]!;
  const workingDays = new Decimal(input.contract.workingDaysPerMonth);

  // Faixa plena (>= 90 -> 0%) com 2 faltas no primeiro posto
  const mFull = calculateMonthlyMeasurement(
    input,
    {
      competence: "2026-06",
      absencesByPost: { [firstPost.postId]: 2 },
      imrScore: 95,
    },
    baseResult,
  );

  const expectedAbsenceDiscount = new Decimal(firstPost.costPerPost).div(workingDays).times(2).toFixed(2);
  assert.equal(mFull.imrGlosaPercent, "0.00");
  assert.equal(mFull.imrGlosaTotal, "0.00");
  assert.equal(mFull.totalAbsenceDiscount, expectedAbsenceDiscount);
  assert.equal(mFull.netInvoiceTotal, mFull.subtotalAfterAbsences);
  assert.ok(mFull.warnings.some((w) => w.code === "MEASUREMENT_ABSENCES_RECORDED"));

  // Faixa leve (80..89 -> 2%)
  const mLight = calculateMonthlyMeasurement(
    input,
    { competence: "2026-06", absencesByPost: {}, imrScore: 84 },
    baseResult,
  );
  assert.equal(mLight.imrGlosaPercent, "2.00");
  assert.equal(
    mLight.netInvoiceTotal,
    new Decimal(mLight.subtotalAfterAbsences).minus(mLight.imrGlosaTotal).toFixed(2),
  );

  // Faixa moderada (70..79 -> 5%)
  const mMod = calculateMonthlyMeasurement(
    input,
    { competence: "2026-06", absencesByPost: {}, imrScore: 72 },
    baseResult,
  );
  assert.equal(mMod.imrGlosaPercent, "5.00");

  // Faixa severa (< 70 -> 10%)
  const mSev = calculateMonthlyMeasurement(
    input,
    { competence: "2026-06", absencesByPost: { [firstPost.postId]: 1 }, imrScore: 60 },
    baseResult,
  );
  assert.equal(mSev.imrGlosaPercent, "10.00");
  assert.ok(mSev.warnings.some((w) => w.code === "MEASUREMENT_IMR_SEVERE"));
  assert.equal(
    mSev.netInvoiceTotal,
    new Decimal(mSev.subtotalAfterAbsences).minus(mSev.imrGlosaTotal).toFixed(2),
  );
});

test("calculateFactGenerator — separa parcela fixa e eventual sob demanda com soma exata", () => {
  const input = loadMultiPostInput();
  const baseResult = calculate(input);
  const fg = calculateFactGenerator(input, baseResult);

  assert.equal(fg.totalMonthly, baseResult.contracts[0]!.totalMonthly);
  assert.equal(
    new Decimal(fg.fixedMonthlyTotal).plus(fg.variableMonthlyTotal).toFixed(2),
    fg.totalMonthly,
  );
  assert.ok(new Decimal(fg.fixedMonthlyTotal).gt(0));
  assert.ok(new Decimal(fg.variableMonthlyTotal).gt(0));
  assert.ok(new Decimal(fg.linkedAccountMonthlyTotal).gt(0));
  assert.equal(fg.maxAnnualCashFlowSavings, fg.variableAnnualTotal);
  assert.equal(fg.posts.length, input.posts.length);

  for (const post of fg.posts) {
    assert.equal(
      new Decimal(post.fixedMonthly).plus(post.variableMonthly).toFixed(2),
      post.totalMonthly,
    );
  }
});

test("SSR — ContractManagementPanel (amendments e measurement) e FactGeneratorSection", () => {
  const input = loadMultiPostInput();
  const result = calculate(input);

  const htmlAmendments = renderToStaticMarkup(
    React.createElement(ContractManagementPanel, {
      area: "amendments",
      input,
      result,
      formatCurrency,
      onApplyAmendment: () => {},
    }),
  );

  assert.match(htmlAmendments, /Alterações contratuais e termos aditivos/);
  assert.match(htmlAmendments, /Serviços e Compras \(limite 25%\)/);
  assert.match(htmlAmendments, /Reforma de Edifício ou Equipamento \(limite 50%\)/);
  assert.match(htmlAmendments, /Aplicar termo aditivo à planilha base/);
  assert.match(htmlAmendments, /SERV-44H/);

  const htmlMeasurement = renderToStaticMarkup(
    React.createElement(ContractManagementPanel, {
      area: "measurement",
      input,
      result,
      formatCurrency,
    }),
  );

  assert.match(htmlMeasurement, /Medição mensal, IMR e glosas/);
  assert.match(htmlMeasurement, /Pontuação do IMR/);
  assert.match(htmlMeasurement, /Valor líquido a faturar/);
  assert.match(htmlMeasurement, /Quadro para conferência da Nota Fiscal/);

  const htmlFactGenerator = renderToStaticMarkup(
    React.createElement(FactGeneratorSection, {
      input,
      result,
      formatCurrency,
    }),
  );

  assert.match(htmlFactGenerator, /Conta-Depósito Vinculada × Pagamento pelo Fato Gerador/);
  assert.match(htmlFactGenerator, /Simulador de movimentação da Conta Vinculada/);
  assert.match(htmlFactGenerator, /Lançar retenção mensal/);
  assert.match(htmlFactGenerator, /Economia máx\. de caixa \(12 meses\)/);
});
