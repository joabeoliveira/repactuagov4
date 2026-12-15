import assert from "node:assert/strict";
import test from "node:test";
import { inflateRawSync } from "node:zlib";
import { buildExportWorkbookModel } from "../src/server/export-model";
import { createDemoInput } from "../src/app/demo-input";
import { createTaxProfileDrafts } from "../src/app/tax-profiles";
import { POST as exportXlsx } from "../src/app/api/export/xlsx/route";
import { calculate, calculateLinkedAccount, calculateRepactuation, projectRenewal, simulateTaxTransition } from "../src/engine/index";
import { serializeXlsx } from "../src/server/ooxml-xlsx";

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
