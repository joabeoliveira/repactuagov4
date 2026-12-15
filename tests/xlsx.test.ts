import assert from "node:assert/strict";
import test from "node:test";
import { inflateRawSync } from "node:zlib";
import { buildExportWorkbookModel } from "../src/server/export-model";
import { buildServiceExportWorkbookModel } from "../src/server/service-export-model";
import { createDemoInput } from "../src/app/demo-input";
import { createTaxProfileDrafts } from "../src/app/tax-profiles";
import { POST as exportXlsx } from "../src/app/api/export/xlsx/route";
import {
  calculate,
  calculateLinkedAccount,
  calculateRepactuation,
  calculateServicePlan,
  calculateServiceReadjustment,
  calculateServiceReequilibrium,
  Decimal,
  projectRenewal,
  projectServiceRenewal,
  simulateTaxTransition,
} from "../src/engine/index";
import { serializeXlsx } from "../src/server/ooxml-xlsx";

function assertWellFormedXml(xml: string): void {
  const body = xml.replace(/^<\?xml[^?]*\?>/, "");
  const tokens = body.match(/<[^>]*>|[^<]+/g) ?? [];
  assert.equal(tokens.join(""), body, "XML contém marcação não fechada");
  const stack: string[] = [];
  for (const token of tokens) {
    if (!token.startsWith("<") || token.startsWith("<?") || token.startsWith("<!--")) continue;
    const nameMatch = token.match(/^<\/?([A-Za-z_][\w:.-]*)/);
    assert.ok(nameMatch, `tag XML inválida: ${token}`);
    const name = nameMatch[1]!;
    if (token.startsWith("</")) {
      assert.equal(stack.pop(), name, `tag de fechamento inesperada: ${token}`);
    } else if (!token.endsWith("/>")) {
      stack.push(name);
    }
  }
  assert.deepEqual(stack, [], "XML com tags abertas");
}

function createRichDemoInput() {
  const input = createDemoInput();
  input.posts = [
    {
      ...input.posts[0]!,
      salaryBase: "2500.00",
      quantity: "2",
      coverageFactor: "1.00",
      benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "500.00", employeeCoparticipation: "120.00" },
      inputs: [{ id: "in-1", category: "MATERIAIS", label: "Material de limpeza", unit: "UN", quantity: "3", unitValue: "45.50", priceSource: "pesquisa" }],
    },
    {
      ...input.posts[0]!,
      id: "post-2",
      code: "LIM-45",
      role: "Auxiliar de limpeza",
      salaryBase: "3100.00",
      quantity: "1",
      coverageFactor: "1.00",
      benefits: { transportFare: "6.20", transportTripsPerDay: "2", foodAllowance: "520.00", employeeCoparticipation: "100.00" },
      inputs: [],
    },
  ];
  return input;
}

function unzipLocalEntries(archive: Uint8Array): Map<string, string> {
  const bytes = Buffer.from(archive);
  const files = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50) {
    const method = bytes.readUInt16LE(offset + 8);
    const compressedSize = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = bytes.toString("utf8", nameStart, nameStart + nameLength);
    const dataStart = nameStart + nameLength + extraLength;
    const dataEnd = dataStart + compressedSize;
    const payload = bytes.subarray(dataStart, dataEnd);
    assert.equal(method, 8, `método ZIP inesperado em ${name}`);
    files.set(name, inflateRawSync(payload).toString("utf8"));
    offset = dataEnd;
  }
  return files;
}

test("gera XLSX estruturado com a identidade visual e impressão configurada", () => {
  const input = createDemoInput();
  const model = buildExportWorkbookModel(input, calculate(input));
  const files = unzipLocalEntries(serializeXlsx(model));
  const styles = files.get("xl/styles.xml");
  const summary = files.get("xl/worksheets/sheet1.xml");
  const post = files.get("xl/worksheets/sheet4.xml");
  const workbook = files.get("xl/workbook.xml");
  assert.ok(styles);
  assert.ok(summary);
  assert.ok(post);
  assert.ok(workbook);
  assert.match(styles, /FF2459E8/);
  assert.match(styles, /FF0D1526/);
  assert.match(styles, /FFFFF4E0/);
  assert.match(summary, /<mergeCell ref="A2:B2"\/>/);
  assert.match(summary, /<sheetPr><pageSetUpPr fitToPage="1"\/><\/sheetPr>/);
  assert.match(summary, /orientation="landscape" fitToWidth="1" fitToHeight="0"/);
  assert.match(post, /orientation="landscape" fitToWidth="2" fitToHeight="0"/);
  assert.match(workbook, /<definedName name="_xlnm\.Print_Titles" localSheetId="3">'Posto 1'!\$1:\$1,'Posto 1'!\$A:\$E<\/definedName>/);
  assert.ok(!summary.includes("</sheetData><pageSetUpPr"));
  assert.match(files.get("xl/worksheets/sheet6.xml") ?? "", /<pane ySplit="1"/);
});

test("preserva abas e valores das memórias auxiliares no OOXML", () => {
  const input = createDemoInput();
  const result = calculate(input);
  const model = buildExportWorkbookModel(input, result, {
    renewal: projectRenewal(input, { year: 2 }, result),
    linkedAccount: calculateLinkedAccount(input, result),
    repactuation: calculateRepactuation(input, { newSalaryBaseByPost: { [input.posts[0]!.id]: "1100" }, retroactiveMonths: 2 }, result),
    taxTransition: simulateTaxTransition(input, { creditableInputShare: "0.4", effectiveCreditRate: "0.25" }, result),
  });
  const files = unzipLocalEntries(serializeXlsx(model));
  const workbook = files.get("xl/workbook.xml")!;
  assert.match(workbook, /Renovação Ano 2/);
  assert.match(workbook, /Conta Vinculada/);
  assert.match(workbook, /Repactuação/);
  assert.match(workbook, /Revisão Tributária/);
  const renewalSheetIndex = model.sheets.findIndex((sheet) => sheet.name === "Renovação Ano 2") + 1;
  const renewalXml = files.get(`xl/worksheets/sheet${renewalSheetIndex}.xml`)!;
  assert.match(renewalXml, /Economia mensal/);
  assert.match(renewalXml, /t="n"/);
  const transitionSheetIndex = model.sheets.findIndex((sheet) => sheet.name === "Revisão Tributária") + 1;
  assert.match(files.get(`xl/worksheets/sheet${transitionSheetIndex}.xml`)!, /Variação\/ano/);
});

test("rota XLSX recalcula e inclui Revisão Tributária quando as opções vêm do cliente", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const input = createDemoInput();
    const result = calculate(input);
    const snapshot = {
      schemaVersion: 1 as const,
      engineVersion: result.engineVersion,
      input,
      taxProfileDrafts: createTaxProfileDrafts(),
      manuallyAdjustedCoverage: [],
      activeStep: 3 as const,
      expandedModules: [],
      auditNotes: {},
      benefitReferences: {},
      cctRecords: [],
    };
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({ snapshot, adjustments: {
        renewal: { year: 3, zeroWorkedNotice: true, residualIndemnifiedNoticeFactor: "0.1", zeroAmortizableInputs: true },
        repactuation: { retroactiveMonths: 2, inputIndex: "0.05", newSalaryBaseByPost: { [input.posts[0]!.id]: "1200" } },
        taxTransition: {
          enabled: true, targetRate: "0.063", currentRegime: input.taxProfile.type, creditableInputShare: "0.5", effectiveCreditRate: "0.2",
        },
      } }),
    });
    const response = await exportXlsx(request);
    assert.equal(response.status, 200);
    const files = unzipLocalEntries(new Uint8Array(await response.arrayBuffer()));
    const workbook = files.get("xl/workbook.xml") ?? "";
    assert.match(workbook, /Revis\u00e3o Tribut\u00e1ria/);
    assert.match(workbook, /Repactua\u00e7\u00e3o/);
    assert.match(workbook, /Renova\u00e7\u00e3o Ano 3/);
    assert.match(workbook, /Conta Vinculada/);
    const sheetNames = [...workbook.matchAll(/<sheet name="([^"]+)"/g)].map((match) => match[1]);
    const transitionXml = files.get(`xl/worksheets/sheet${sheetNames.indexOf("Revis\u00e3o Tribut\u00e1ria") + 1}.xml`) ?? "";
    assert.match(transitionXml, /t="n"/);
    assert.ok([...files.entries()].some(([name, xml]) => name.startsWith("xl/worksheets/sheet") && xml.includes("TAX_TRANSITION_EFFECTIVE_LOAD_REQUIRES_EVIDENCE")));
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("rota XLSX gera o workbook do regime Sem DEMO com itens de serviço e BDI", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const base = createDemoInput();
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({ servicePlan: {
        calculationId: "sem-demo-teste",
        referenceDate: base.referenceDate,
        taxProfile: base.taxProfile,
        contract: base.contract,
        parameters: base.parameters,
        items: [{ id: "sd-1", code: "HT-01", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "120.00" }],
      } }),
    });
    const response = await exportXlsx(request);
    assert.equal(response.status, 200);
    const files = unzipLocalEntries(new Uint8Array(await response.arrayBuffer()));
    const workbook = files.get("xl/workbook.xml") ?? "";
    assert.match(workbook, /Itens de Servi/);
    assert.match(workbook, /BDI/);
    assert.ok([...files.entries()].some(([name, xml]) => name.startsWith("xl/worksheets/sheet") && xml.includes("Hora t") && xml.includes("4800.00")));
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("rota XLSX recusa planilha Sem DEMO sem item de serviço", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const base = createDemoInput();
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({ servicePlan: {
        referenceDate: base.referenceDate, taxProfile: base.taxProfile, contract: base.contract, parameters: base.parameters, items: [],
      } }),
    });
    const response = await exportXlsx(request);
    assert.equal(response.status, 400);
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("rota XLSX do Sem DEMO inclui as abas de reajuste e reequilíbrio", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const base = createDemoInput();
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({
        servicePlan: {
          calculationId: "sem-demo-teste", referenceDate: "2026-01-01", taxProfile: base.taxProfile, contract: base.contract, parameters: base.parameters,
          items: [{ id: "sd-1", code: "HT-01", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "120.00" }],
        },
        serviceAdjustments: {
          readjustment: { indexName: "IPCA", indexRate: "0.05", baseDate: "2026-01-01", applicationDate: "2027-01-01", retroactiveMonths: 2 },
          reequilibrium: { variation: "0.1", justification: "Alta documentada do aço", retroactiveMonths: 1 },
        },
      }),
    });
    const response = await exportXlsx(request);
    assert.equal(response.status, 200);
    const files = unzipLocalEntries(new Uint8Array(await response.arrayBuffer()));
    const workbook = files.get("xl/workbook.xml") ?? "";
    assert.match(workbook, /Reajuste/);
    assert.match(workbook, /Reequil/);
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("rota XLSX do Sem DEMO recusa reajuste antes do interregno de 12 meses", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const base = createDemoInput();
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({
        servicePlan: {
          referenceDate: "2026-01-01", taxProfile: base.taxProfile, contract: base.contract, parameters: base.parameters,
          items: [{ id: "sd-1", code: "HT-01", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "120.00" }],
        },
        serviceAdjustments: { readjustment: { indexName: "IPCA", indexRate: "0.05", applicationDate: "2026-06-01" } },
      }),
    });
    const response = await exportXlsx(request);
    assert.equal(response.status, 400);
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("rota XLSX do Sem DEMO inclui a aba de renovação", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const base = createDemoInput();
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({
        servicePlan: {
          referenceDate: "2026-01-01", taxProfile: base.taxProfile, contract: base.contract, parameters: base.parameters,
          items: [{ id: "sd-1", code: "HT-01", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "120.00" }],
        },
        serviceAdjustments: { renewal: { extensionMonths: 24, indexName: "IPCA", indexRate: "0.05" } },
      }),
    });
    const response = await exportXlsx(request);
    assert.equal(response.status, 200);
    const files = unzipLocalEntries(new Uint8Array(await response.arrayBuffer()));
    const workbook = files.get("xl/workbook.xml") ?? "";
    assert.match(workbook, /Renova/);
    assert.ok([...files.entries()].some(([name, xml]) => name.startsWith("xl/worksheets/sheet") && xml.includes("Ano 3")));
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("grava fórmulas dinâmicas com valor em cache nos totais e derivados do DEMO", () => {
  const input = createRichDemoInput();
  const result = calculate(input);
  const renewal = projectRenewal(input, { year: 2 }, result);
  const linkedAccount = calculateLinkedAccount(input, result);
  const repactuation = calculateRepactuation(input, { newSalaryBaseByPost: { [input.posts[0]!.id]: "2900.00" }, inputIndex: "0.05", retroactiveMonths: 3 }, result);
  const taxTransition = simulateTaxTransition(input, { creditableInputShare: "0.4", effectiveCreditRate: "0.25" }, result);
  const model = buildExportWorkbookModel(input, result, { renewal, linkedAccount, repactuation, taxTransition });
  const files = unzipLocalEntries(serializeXlsx(model));
  for (const [name, xml] of files) assertWellFormedXml(xml);

  const workbook = files.get("xl/workbook.xml")!;
  assert.match(workbook, /<calcPr calcId="0" fullCalcOnLoad="1"\/>/);

  const sheet = (name: string) => files.get(`xl/worksheets/sheet${model.sheets.findIndex((item) => item.name === name) + 1}.xml`)!;

  const global = new Decimal(result.contracts[0]!.totalMonthly).times(input.contract.durationMonths).toFixed(2);
  assert.ok(sheet("Resumo Geral").includes(`<f>B14*B9</f><v>${global}</v></c>`));
  assert.ok(!/<c r="B15"[^>]*t="/.test(sheet("Resumo Geral")));

  const post = result.contracts[0]!.posts[0]!;
  const m1 = post.modules.find((module) => module.code === "M1")!;
  const m23 = post.modules.find((module) => module.code === "M2.3")!;
  const m6 = post.modules.find((module) => module.code === "M6")!;
  const postSheet = sheet("Posto 1");
  assert.ok(postSheet.includes(`<c r="H6" s="8"><f>SUM(H2:H5)</f><v>${m1.total}</v></c>`));
  assert.ok(postSheet.includes(`<f>SUM(H19:H20)</f><v>${m23.total}</v></c>`));
  assert.ok(postSheet.includes(`<f>SUM(H43:H43)</f><v>${m6.total}</v></c>`));

  assert.ok(sheet("Renovação Ano 2").includes(`<f>B4-B3</f><v>${renewal.monthlyDifference}</v></c>`));
  assert.ok(sheet("Renovação Ano 2").includes(`<f>D12-C12</f><v>${renewal.rubrics[0]!.difference}</v></c>`));

  assert.ok(sheet("Conta Vinculada").includes(`<f>E2+F2+G2+I2</f><v>${linkedAccount.posts[0]!.monthlyRetentionPerEmployee}</v></c>`));

  const repSheet = sheet("Repactuação");
  assert.ok(repSheet.includes(`<f>D3-C3</f><v>${repactuation.posts[0]!.monthlyDifference}</v></c>`));
  assert.ok(repSheet.includes(`<f>ROUND(E3*$F$2,2)</f><v>${repactuation.posts[0]!.retroactiveDifference}</v></c>`));
  assert.ok(repSheet.includes(`<f>SUM(E3:E4)</f><v>${repactuation.monthlyDifference}</v></c>`));

  const taxSheet = sheet("Revisão Tributária");
  assert.ok(taxSheet.includes(`<f>E7-D7</f><v>${taxTransition.monthlyDifference}</v></c>`));
  assert.ok(taxSheet.includes(`<f>ROUND((E7-D7)/D7*100,2)</f><v>${taxTransition.monthlyChangePercent}</v></c>`));
  assert.ok(taxSheet.includes(`<f>F7*12</f><v>${taxTransition.annualDifference}</v></c>`));
});

test("grava fórmulas dinâmicas com valor em cache no fluxo Sem DEMO", () => {
  const base = createDemoInput();
  const servicePlan = {
    calculationId: "sem-demo-formulas",
    referenceDate: base.referenceDate,
    taxProfile: base.taxProfile,
    contract: base.contract,
    parameters: base.parameters,
    items: [
      { id: "sd-1", code: "HT-01", description: "Hora técnica de eletricista", unit: "HORA_TECNICA" as const, monthlyQuantity: "40", directUnitCost: "120.00" },
      { id: "sd-2", code: "M2-01", description: "Limpeza de área", unit: "M2" as const, monthlyQuantity: "1250.5", directUnitCost: "3.33" },
    ],
  };
  const result = calculateServicePlan(servicePlan);
  const readjustment = calculateServiceReadjustment(servicePlan, { indexName: "IPCA", indexRate: "0.05", baseDate: "2026-01-01", applicationDate: "2027-01-01", retroactiveMonths: 2 });
  const reequilibrium = calculateServiceReequilibrium(servicePlan, { variation: "0.1", justification: "Alta documentada do aço", retroactiveMonths: 1 });
  const renewal = projectServiceRenewal(servicePlan, { extensionMonths: 24, indexName: "IPCA", indexRate: "0.05" });
  const model = buildServiceExportWorkbookModel(servicePlan, result, { readjustment, reequilibrium, renewal });
  const files = unzipLocalEntries(serializeXlsx(model));
  for (const [name, xml] of files) assertWellFormedXml(xml);

  assert.match(files.get("xl/workbook.xml")!, /<calcPr calcId="0" fullCalcOnLoad="1"\/>/);
  const sheet = (name: string) => files.get(`xl/worksheets/sheet${model.sheets.findIndex((item) => item.name === name) + 1}.xml`)!;

  const global = new Decimal(result.totalMonthly).times(servicePlan.contract.durationMonths).toFixed(2);
  assert.ok(sheet("Resumo Geral").includes(`<f>B14*B9</f><v>${global}</v></c>`));

  const itemsSheet = sheet("Itens de Serviço");
  assert.ok(itemsSheet.includes(`<f>ROUND(D2*E2,2)</f><v>${result.items[0]!.directMonthlyCost}</v></c>`));
  assert.ok(itemsSheet.includes(`<f>ROUND(D3*E3,2)</f><v>${result.items[1]!.directMonthlyCost}</v></c>`));
  assert.ok(itemsSheet.includes(`<f>SUM(F2:F3)</f><v>${result.directSubtotal}</v></c>`));

  const readjustmentSheet = sheet("Reajuste");
  assert.ok(readjustmentSheet.includes(`<f>B9-B8</f><v>${readjustment.monthlyDifference}</v></c>`));
  assert.ok(readjustmentSheet.includes(`<f>ROUND(B10*B7,2)</f><v>${readjustment.retroactiveDifference}</v></c>`));
  assert.ok(readjustmentSheet.includes(`<f>F15-E15</f><v>${readjustment.items[0]!.monthlyDifference}</v></c>`));

  const reequilibriumSheet = sheet("Reequilíbrio");
  assert.ok(reequilibriumSheet.includes(`<f>B7-B6</f><v>${reequilibrium.monthlyDifference}</v></c>`));
  assert.ok(reequilibriumSheet.includes(`<f>ROUND(B8*B5,2)</f><v>${reequilibrium.retroactiveDifference}</v></c>`));

  const renewalSheet = sheet("Renovação");
  assert.ok(renewalSheet.includes(`<f>SUM(D8:D9)</f><v>${renewal.extensionTotal}</v></c>`));
  assert.ok(renewalSheet.includes(`<f>ROUND($B$4*(1+$B$3)*B8,2)</f><v>${renewal.years[0]!.annualTotal}</v></c>`));
});
