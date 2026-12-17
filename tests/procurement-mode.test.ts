import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { calculate, Decimal } from "../src/engine/index";
import { createDemoInput } from "../src/app/demo-input";
import { formatCurrency } from "../src/app/currency-input";
import { isPlanSnapshot, type PlanSnapshot } from "../src/app/plan-snapshot";
import {
  createDefaultProcurementSettings,
  DEFAULT_DISPENSA_VALUE_LIMIT,
  evaluateDispensa,
  evaluateSrp,
  formatProcurementSummaryText,
} from "../src/app/procurement-mode";
import { createTaxProfileDrafts } from "../src/app/tax-profiles";
import { buildExportWorkbookModel } from "../src/server/export-model";
import { buildReportPdf } from "../src/server/pdf-report";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", source: "", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { ProcurementPanel, ProcurementSummary } = await import("../src/app/procurement-panel");

function makeBaseSnapshot(): PlanSnapshot {
  return {
    schemaVersion: 1,
    engineVersion: "0.1.0",
    input: createDemoInput(),
    taxProfileDrafts: createTaxProfileDrafts(),
    manuallyAdjustedCoverage: [],
    activeStep: 1,
    expandedModules: ["M1"],
    auditNotes: {},
    benefitReferences: {},
    cctRecords: [],
  };
}

test("createDefaultProcurementSettings inicializa Dispensa e SRP com padrões corretos", () => {
  const dispensa = createDefaultProcurementSettings("DISPENSA");
  assert.equal(dispensa.mode, "DISPENSA");
  assert.equal(dispensa.dispensa.hypothesis, "VALOR_SERVICOS");
  assert.equal(dispensa.dispensa.valueLimit, DEFAULT_DISPENSA_VALUE_LIMIT);

  const srp = createDefaultProcurementSettings("SRP");
  assert.equal(srp.mode, "SRP");
  assert.equal(srp.srp.ataMonths, 12);
});

test("evaluateDispensa compara valor global estimado com limite editável e detecta emergencial > 12 meses", () => {
  const input = createDemoInput();
  input.contract.durationMonths = 12;
  const settings = createDefaultProcurementSettings("DISPENSA");

  const within = evaluateDispensa(settings.dispensa, input, calculate(input));
  assert.equal(within.limitStatus, "WITHIN_LIMIT");

  input.posts[0]!.salaryBase = "5000.00";
  const above = evaluateDispensa(settings.dispensa, input, calculate(input));
  assert.equal(above.limitStatus, "ABOVE_LIMIT");

  input.contract.durationMonths = 18;
  const emergencial = evaluateDispensa({ ...settings.dispensa, hypothesis: "EMERGENCIAL" }, input, calculate(input));
  assert.equal(emergencial.emergencialExceeds12Months, true);
});

test("evaluateSrp calcula preço unitário mensal, máximo mensal e valor estimado da ata", () => {
  const input = createDemoInput();
  const result = calculate(input);
  const post = input.posts[0]!;
  const postResult = result.contracts[0]!.posts[0]!;

  const srp = createDefaultProcurementSettings("SRP");
  srp.srp.ataMonths = 12;
  srp.srp.minQuantityByPost = { [post.id]: "1" };
  srp.srp.maxQuantityByPost = { [post.id]: "4" };

  const evaluation = evaluateSrp(srp.srp, input, result);
  assert.equal(evaluation.posts.length, 1);
  assert.equal(evaluation.posts[0]!.unitMonthlyPrice, new Decimal(postResult.costPerPost).toFixed(2));
  assert.equal(evaluation.posts[0]!.maxMonthlyValue, new Decimal(postResult.costPerPost).times(4).toFixed(2));
  assert.equal(evaluation.totalAtaValue, new Decimal(postResult.costPerPost).times(4).times(12).toFixed(2));
});

test("ProcurementPanel e ProcurementSummary renderizam Dispensa, SRP e Licitação com textos acessíveis", () => {
  const input = createDemoInput();
  const result = calculate(input);

  const dispensaMarkup = renderToStaticMarkup(
    createElement(ProcurementPanel, {
      settings: createDefaultProcurementSettings("DISPENSA"),
      onChange: () => {},
      input,
      result,
      formatCurrency,
    }),
  );
  assert.match(dispensaMarkup, /Decreto nº 12\.343\/2024/);
  assert.match(dispensaMarkup, /dedicação exclusiva de mão de obra/);
  assert.match(dispensaMarkup, /Acima do limite|Dentro do limite/);

  const srpMarkup = renderToStaticMarkup(
    createElement(ProcurementPanel, {
      settings: createDefaultProcurementSettings("SRP"),
      onChange: () => {},
      input,
      result,
      formatCurrency,
    }),
  );
  assert.match(srpMarkup, /não constituem compromisso de contratação/);
  assert.match(srpMarkup, /Quantidade máxima estimada/);

  const srpSummary = renderToStaticMarkup(
    createElement(ProcurementSummary, {
      settings: createDefaultProcurementSettings("SRP"),
      input,
      result,
      formatCurrency,
    }),
  );
  assert.match(srpSummary, /SRP/);
  assert.match(srpSummary, /valor estimado da ata/);

  const dispensaSummaryText = formatProcurementSummaryText(
    createDefaultProcurementSettings("DISPENSA"),
    input,
    result,
    formatCurrency,
  );
  assert.equal(dispensaSummaryText.title, "Dispensa");
});

test("isPlanSnapshot aceita snapshots antigos sem procurement e valida procurement estritamente", () => {
  const legacy = makeBaseSnapshot();
  assert.equal(isPlanSnapshot(legacy), true);

  const withSrp: PlanSnapshot = {
    ...legacy,
    procurement: createDefaultProcurementSettings("SRP"),
  };
  assert.equal(isPlanSnapshot(withSrp), true);

  const invalidMode = { ...legacy, procurement: { ...createDefaultProcurementSettings("SRP"), mode: "INVALIDO" } };
  assert.equal(isPlanSnapshot(invalidMode), false);

  const invalidAtaMonths = {
    ...legacy,
    procurement: {
      ...createDefaultProcurementSettings("SRP"),
      srp: { maxQuantityByPost: {}, ataMonths: 0 },
    },
  };
  assert.equal(isPlanSnapshot(invalidAtaMonths), false);
});

test("exportação XLSX e PDF incluem modalidade, dispensa e SRP no Resumo Geral", () => {
  const input = createDemoInput();
  const result = calculate(input);

  const dispensaSettings = createDefaultProcurementSettings("DISPENSA");
  const dispensaModel = buildExportWorkbookModel(input, result, { procurement: dispensaSettings });
  const dispensaSummary = dispensaModel.sheets.find((sheet) => sheet.name === "Resumo Geral")!;
  assert.ok(dispensaSummary.rows.some((row) => row[0] === "Modalidade" && row[1] === "Dispensa de licitação"));
  assert.ok(dispensaSummary.rows.some((row) => row[0] === "Situação frente ao limite"));

  const srpSettings = createDefaultProcurementSettings("SRP");
  srpSettings.srp.maxQuantityByPost = { [input.posts[0]!.id]: "3" };
  const srpModel = buildExportWorkbookModel(input, result, { procurement: srpSettings });
  const srpSummary = srpModel.sheets.find((sheet) => sheet.name === "Resumo Geral")!;
  assert.ok(srpSummary.rows.some((row) => row[0] === "Modalidade" && row[1] === "Sistema de Registro de Preços (SRP)"));
  assert.ok(srpSummary.rows.some((row) => row[0] === "Valor total estimado da ata (R$)"));

  const pdfBytes = buildReportPdf(srpModel);
  assert.ok(pdfBytes.byteLength > 1000);
});
