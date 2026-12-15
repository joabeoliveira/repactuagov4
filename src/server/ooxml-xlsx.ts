import { deflateRawSync } from "node:zlib";
import type { ExportCell, ExportSheetModel, ExportWorkbookModel } from "./export-model";
import { isFormulaCell } from "./export-model";

const BRAND_TEXT = "0D1526";
const BRAND_BLUE = "2459E8";
const BRAND_AMBER = "FFF4E0";
const BRAND_AMBER_TEXT = "A35F00";
const BRAND_SECONDARY = "F1F3F7";
const BRAND_BORDER = "E7EAF0";
const MAX_SHEETS = 255;

type ZipEntry = { name: string; data: Buffer };
type CellType = "text" | "number";

function xmlEscape(value: string): string {
  return value.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function columnName(index: number): string {
  let n = index + 1;
  let name = "";
  while (n > 0) {
    const remainder = (n - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function numericCell(sheet: ExportSheetModel, rowIndex: number, columnIndex: number, value: ExportCell): boolean {
  if (rowIndex < 0) return false;
  if (/^Posto \d+$/.test(sheet.name) && [5, 6, 7].includes(columnIndex)) {
    if (typeof value !== "number" && typeof value !== "string") return false;
    if (typeof value === "string" && !/^-?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())) return false;
    const raw = String(value);
    const mantissa = raw.split(/[eE]/, 1)[0] ?? raw;
    const digits = mantissa.replace(/[-.]/g, "").replace(/^0+/, "");
    return digits.length <= 15 && Number.isFinite(Number(value));
  }
  const numericColumns: Record<string, number[]> = {
    "Resumo Geral": [1],
    Postos: [2, 3, 4, 5, 6],
    "Memória por posto": [6, 7, 8],
    "Aux. VT e VA": [2, 3, 4, 5, 6, 7],
    "Aux. Insumos": [7, 8, 9, 10, 11],
    Parâmetros: [1],
    "Renovação Ano 2": [1, 2, 3, 4, 5],
    "Conta Vinculada": [2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    Repactuação: [2, 3, 4, 5],
    ["Revis\u00e3o Tribut\u00e1ria"]: [3, 4, 5, 6, 7, 8],
  };
  if (!numericColumns[sheet.name]?.includes(columnIndex)) return false;
  if (typeof value !== "number" && typeof value !== "string") return false;
  if (typeof value === "string" && !/^-?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())) return false;

  // Excel preserves at most 15 significant decimal digits. Keep longer values
  // as text instead of silently changing the snapshot while serializing it.
  const raw = String(value);
  const mantissa = raw.split(/[eE]/, 1)[0] ?? raw;
  const digits = mantissa.replace(/[-.]/g, "").replace(/^0+/, "");
  if (digits.length > 15) return false;
  return Number.isFinite(Number(value));
}

function numberStyle(sheet: ExportSheetModel, columnIndex: number, row: ExportCell[]): number {
  const header = sheet.columns[columnIndex] ?? "";
  if (/^Posto \d+$/.test(sheet.name)) {
    if (columnIndex === 6) return 4;
    if (columnIndex === 5 || columnIndex === 7) return 3;
  }
  if (/taxa|percentual/i.test(header)) return 4;
  if (sheet.name === "Resumo Geral" && columnIndex === 1 && (String(row[0]).includes("(R$)") || /^M[1-6](?:\.\d)? ·/.test(String(row[0])))) return 3;
  if (/\(R\$\)|base|valor \(R\$\)|custo|benefícios líquidos|VT líquido/i.test(header)) return 3;
  return 2;
}

function formulaCacheXml(cell: { formula: string; value: string | number }): { formula: string; value: string } {
  const formula = cell.formula.trim().replace(/^=/, "");
  if (!formula) throw new Error("Célula XLSX com fórmula vazia.");
  const value = typeof cell.value === "number" ? String(cell.value) : cell.value.trim();
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(value) || !Number.isFinite(Number(value))) {
    throw new Error(`Célula XLSX com valor em cache de fórmula inválido: ${String(cell.value)}`);
  }
  return { formula, value };
}

function cellXml(address: string, value: ExportCell, style: number, asNumber = false): string {
  if (isFormulaCell(value)) {
    const cached = formulaCacheXml(value);
    return `<c r="${address}" s="${style}"><f>${xmlEscape(cached.formula)}</f><v>${cached.value}</v></c>`;
  }
  if (value === null || value === undefined || value === "") return `<c r="${address}" s="${style}"/>`;
  if (typeof value === "number") {
    return Number.isFinite(value) ? `<c r="${address}" s="${style}" t="n"><v>${value}</v></c>` : `<c r="${address}" s="${style}"/>`;
  }
  if (asNumber) return `<c r="${address}" s="${style}" t="n"><v>${Number(value).toString()}</v></c>`;
  return `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(String(value))}</t></is></c>`;
}

function worksheetXml(sheet: ExportSheetModel, sheetIndex: number): string {
  const widthCount = Math.max(sheet.columns.length, ...sheet.rows.map((row) => row.length), 1);
  const allRows: ExportCell[][] = [sheet.columns, ...sheet.rows];
  const maxRow = Math.max(allRows.length, 1);
  const maxCell = `${columnName(widthCount - 1)}${maxRow}`;
  const columns = Array.from({ length: widthCount }, (_, index) => {
    const width = Math.min(Math.max(sheet.columnWidths[index] ?? 18, 8), 72);
    return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`;
  }).join("");
  const rows = allRows.map((row, rowIndex) => {
    const excelRow = rowIndex + 1;
    const isModuleTotal = /^Posto \d+$/.test(sheet.name) && row[0] === "Total do módulo";
    const cells = row.map((value, columnIndex) => {
      let style = rowIndex === 0 ? 1 : 2;
      if (sheet.name === "Resumo Geral" && rowIndex === 1) style = 5;
      else if (sheet.name === "Resumo Geral" && rowIndex === 2) style = 6;
      else if (isModuleTotal) style = columnIndex === 7 ? 8 : 7;
      const asNumber = isFormulaCell(value) || numericCell(sheet, rowIndex - 1, columnIndex, value);
      if (asNumber && rowIndex !== 0 && !(sheet.name === "Resumo Geral" && rowIndex <= 2) && !isModuleTotal) style = numberStyle(sheet, columnIndex, row);
      return cellXml(`${columnName(columnIndex)}${excelRow}`, value, style, asNumber);
    }).join("");
    const height = rowIndex === 0 ? 28 : sheet.name === "Resumo Geral" && rowIndex === 1 ? 32 : isModuleTotal ? 24 : 21;
    return `<row r="${excelRow}" ht="${height}" customHeight="1">${cells}</row>`;
  }).join("");
  const autoFilter = maxRow > 1 && sheet.name !== "Resumo Geral" ? `<autoFilter ref="A1:${maxCell}"/>` : "";
  const mergedTitle = sheet.name === "Resumo Geral" ? "<mergeCells count=\"1\"><mergeCell ref=\"A2:B2\"/></mergeCells>" : "";
  const sheetProperties = `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`;
  const pageWidth = /^Posto \d+$/.test(sheet.name) ? 2 : 1;
  const pageSetup = `<pageSetup orientation="landscape" fitToWidth="${pageWidth}" fitToHeight="0"/>`;
  const sheetState = `<sheetView showGridLines="0" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${sheetProperties}<dimension ref="A1:${maxCell}"/><sheetViews>${sheetState}</sheetViews><sheetFormatPr defaultRowHeight="21"/><cols>${columns}</cols><sheetData>${rows}</sheetData>${autoFilter}${mergedTitle}<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>${pageSetup}</worksheet>`;
}

function workbookXml(model: ExportWorkbookModel): string {
  const sheets = model.sheets.map((sheet, index) => `<sheet name="${xmlEscape(sheet.name.slice(0, 31))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("");
  const printTitles = model.sheets.map((sheet, index) => /^Posto \d+$/.test(sheet.name)
    ? `<definedName name="_xlnm.Print_Titles" localSheetId="${index}">'${xmlEscape(sheet.name)}'!$1:$1,'${xmlEscape(sheet.name)}'!$A:$E</definedName>`
    : "").join("");
  const definedNames = printTitles ? `<definedNames>${printTitles}</definedNames>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><fileVersion appName="xl"/><workbookPr defaultThemeVersion="124226"/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews><sheets>${sheets}</sheets>${definedNames}<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`;
}

function workbookRelationships(sheetCount: number): string {
  const sheets = Array.from({ length: sheetCount }, (_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("");
  const styles = `<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets}${styles}</Relationships>`;
}

function contentTypes(sheetCount: number): string {
  const sheets = Array.from({ length: sheetCount }, (_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets}</Types>`;
}

function stylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]-&quot;R$&quot; #,##0.00"/><numFmt numFmtId="165" formatCode="0.00%"/></numFmts><fonts count="5"><font><sz val="10"/><color rgb="FF${BRAND_TEXT}"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="10"/><color rgb="FF${BRAND_TEXT}"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="10"/><color rgb="FF${BRAND_AMBER_TEXT}"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${BRAND_BLUE}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${BRAND_AMBER}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${BRAND_TEXT}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${BRAND_SECONDARY}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF8F9FB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF${BRAND_BORDER}"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="0" fontId="3" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="left" vertical="center"/></xf><xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="2" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"><alignment horizontal="right" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotTableStyleLight16"/></styleSheet>`;
}

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(entries: ZipEntry[]): Uint8Array {
  if (entries.length > 0xffff) throw new Error("O pacote XLSX excedeu o limite de arquivos ZIP.");
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const compressed = deflateRawSync(entry.data, { level: 6 });
    const crc = crc32(entry.data);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    name.copy(local, 30);
    localParts.push(local, compressed);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    centralParts.push(central);
    offset += local.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function textFile(name: string, content: string): ZipEntry {
  return { name, data: Buffer.from(content, "utf8") };
}

/**
 * Serialize a non-homologated workbook snapshot. Totals and derived rows can
 * carry dynamic formulas (`{ formula, value }`) with the engine value cached
 * in `<v>` and `fullCalcOnLoad` in workbook.xml so Excel/LibreOffice can
 * recalculate them; static cells keep the same typing rules as before.
 * Monetary/percentage values are typed as numbers only when Excel's 15-digit
 * precision limit can preserve them; longer decimal strings remain text.
 */
export function serializeXlsx(model: ExportWorkbookModel): Uint8Array {
  if (!model.sheets.length || model.sheets.length > MAX_SHEETS) throw new Error("Quantidade de abas XLSX inválida.");
  const names = model.sheets.map((sheet) => sheet.name);
  if (names.some((name) => !name || name.length > 31 || /[\\/?*:[\]]/.test(name)) || new Set(names).size !== names.length) {
    throw new Error("O arquivo contém nome de aba inválido ou duplicado.");
  }
  if (model.sheets.some((sheet) => sheet.columns.length > 16_384 || sheet.rows.length + 1 > 1_048_576 ||
    [sheet.name, ...sheet.columns, ...sheet.rows.flat()].some((value) => typeof value === "string"
      ? value.length > 32_767
      : isFormulaCell(value) && (value.formula.length > 32_767 || String(value.value).length > 32_767)))) {
    throw new Error("O arquivo excede os limites de texto, linhas ou colunas do formato XLSX.");
  }

  const entries: ZipEntry[] = [
    textFile("[Content_Types].xml", contentTypes(model.sheets.length)),
    textFile("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    textFile("xl/workbook.xml", workbookXml(model)),
    textFile("xl/_rels/workbook.xml.rels", workbookRelationships(model.sheets.length)),
    textFile("xl/styles.xml", stylesXml()),
    ...model.sheets.map((sheet, index) => textFile(`xl/worksheets/sheet${index + 1}.xml`, worksheetXml(sheet, index))),
  ];
  return zip(entries);
}
