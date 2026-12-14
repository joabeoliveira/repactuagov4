import assert from "node:assert/strict";
import test from "node:test";
import { inflateRawSync } from "node:zlib";
import { buildExportWorkbookModel } from "../src/server/export-model";
import { createDemoInput } from "../src/app/demo-input";
import { calculate, calculateLinkedAccount, calculateRepactuation, projectRenewal } from "../src/engine/index";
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
  });
  const files = unzipLocalEntries(serializeXlsx(model));
  const workbook = files.get("xl/workbook.xml")!;
  assert.match(workbook, /Renovação Ano 2/);
  assert.match(workbook, /Conta Vinculada/);
  assert.match(workbook, /Repactuação/);
  const renewalSheetIndex = model.sheets.findIndex((sheet) => sheet.name === "Renovação Ano 2") + 1;
  const renewalXml = files.get(`xl/worksheets/sheet${renewalSheetIndex}.xml`)!;
  assert.match(renewalXml, /Economia mensal/);
  assert.match(renewalXml, /t="n"/);
});
