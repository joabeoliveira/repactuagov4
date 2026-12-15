/**
 * Relatório PDF A4 (não é PDF/A certificado — PDF/A exigirá embutir fonte TTF e
 * output intent) gerado a partir do mesmo ExportWorkbookModel usado no XLSX.
 *
 * Escritor PDF 1.4 minimalista em TypeScript puro, sem dependências: fonte
 * Helvetica/Helvetica-Bold com /WinAnsiEncoding, streams literais (sem
 * compressão), xref e trailer clássicos. O layout faz duas passadas para
 * calcular o total de páginas exibido no rodapé ("Página X de Y").
 */
import type { ExportCell, ExportWorkbookModel } from "./export-model";

export const PDF_REPORT_DISCLAIMER =
  "Relatório PDF A4 (não é PDF/A certificado — PDF/A exigirá embutir fonte TTF e output intent)";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const BOTTOM_LIMIT = 48;

const BODY_FONT_SIZE = 7;
const BODY_LINE_HEIGHT = 8.4;
const HEADER_FONT_SIZE = 7;
const HEADER_LINE_HEIGHT = 8.4;
const CELL_PAD_X = 2.5;
const ROW_PAD_Y = 2;

type FontKey = "regular" | "bold";

// Larguras AFM (milésimos de em) da Helvetica e Helvetica-Bold para ASCII.
const HELVETICA_WIDTHS: Record<number, number> = {
  32: 278, 33: 278, 34: 355, 35: 556, 36: 556, 37: 889, 38: 667, 39: 191,
  40: 333, 41: 333, 42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278,
  48: 556, 49: 556, 50: 556, 51: 556, 52: 556, 53: 556, 54: 556, 55: 556,
  56: 556, 57: 556, 58: 278, 59: 278, 60: 584, 61: 584, 62: 584, 63: 556,
  64: 1015, 65: 667, 66: 667, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778,
  72: 722, 73: 278, 74: 500, 75: 667, 76: 556, 77: 833, 78: 722, 79: 778,
  80: 667, 81: 778, 82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944,
  88: 667, 89: 667, 90: 611, 91: 278, 92: 278, 93: 278, 94: 469, 95: 556,
  96: 333, 97: 556, 98: 556, 99: 500, 100: 556, 101: 556, 102: 278, 103: 556,
  104: 556, 105: 222, 106: 222, 107: 500, 108: 222, 109: 833, 110: 556,
  111: 556, 112: 556, 113: 556, 114: 333, 115: 500, 116: 278, 117: 556,
  118: 500, 119: 722, 120: 500, 121: 500, 122: 500, 123: 334, 124: 260,
  125: 334, 126: 584,
};

const HELVETICA_BOLD_WIDTHS: Record<number, number> = {
  32: 278, 33: 333, 34: 474, 35: 556, 36: 556, 37: 889, 38: 722, 39: 238,
  40: 333, 41: 333, 42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278,
  48: 556, 49: 556, 50: 556, 51: 556, 52: 556, 53: 556, 54: 556, 55: 556,
  56: 556, 57: 556, 58: 333, 59: 333, 60: 584, 61: 584, 62: 584, 63: 611,
  64: 975, 65: 722, 66: 722, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778,
  72: 722, 73: 278, 74: 556, 75: 722, 76: 611, 77: 833, 78: 722, 79: 778,
  80: 667, 81: 778, 82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944,
  88: 667, 89: 667, 90: 611, 91: 333, 92: 278, 93: 333, 94: 584, 95: 556,
  96: 333, 97: 556, 98: 611, 99: 556, 100: 611, 101: 556, 102: 333, 103: 611,
  104: 611, 105: 278, 106: 278, 107: 556, 108: 278, 109: 889, 110: 611,
  111: 611, 112: 611, 113: 611, 114: 389, 115: 556, 116: 333, 117: 611,
  118: 556, 119: 778, 120: 556, 121: 556, 122: 500, 123: 389, 124: 280,
  125: 389, 126: 584,
};

// Unicode -> byte WinAnsi (CP1252) para os caracteres fora de 32-126 / 160-255.
const WINANSI_SPECIAL: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f,
};

/**
 * Converte texto Unicode em uma string cujo code unit é o byte WinAnsi.
 * Translitera o que não existe em WinAnsi e troca o restante por '?'.
 * Preserva '\n' como marcador de quebra explícita (removido no wrap).
 */
export function toWinAnsiText(text: string): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (cp === 0x0a) { out += "\n"; continue; }
    if (cp === 0x0d) continue;
    if (cp === 0x09) { out += " "; continue; }
    if (cp === 0x00a0) { out += " "; continue; }
    if (cp === 0x2212) { out += "-"; continue; }
    if (cp === 0x00b7) { out += "-"; continue; }
    if (cp === 0x2026) { out += "..."; continue; }
    const special = WINANSI_SPECIAL[cp];
    if (special !== undefined) { out += String.fromCharCode(special); continue; }
    if (cp >= 32 && cp <= 126) { out += ch; continue; }
    if (cp >= 160 && cp <= 255) { out += String.fromCharCode(cp); continue; }
    out += "?";
  }
  return out;
}

function escapePdfString(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function charWidth(code: number, font: FontKey): number {
  const table = font === "bold" ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  const known = table[code];
  if (known !== undefined) return known;
  return font === "bold" ? 500 : 556;
}

export function measureText(text: string, font: FontKey, size: number): number {
  let units = 0;
  for (let i = 0; i < text.length; i += 1) units += charWidth(text.charCodeAt(i), font);
  return (units / 1000) * size;
}

export function wrapText(text: string, font: FontKey, size: number, maxWidth: number): string[] {
  const limit = maxWidth > 1 ? maxWidth : 1;
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph.length === 0) { lines.push(""); continue; }
    let current = "";
    for (const word of paragraph.split(" ")) {
      if (word === "") continue;
      const candidate = current === "" ? word : `${current} ${word}`;
      if (measureText(candidate, font, size) <= limit) { current = candidate; continue; }
      if (current !== "") { lines.push(current); current = ""; }
      if (measureText(word, font, size) <= limit) { current = word; continue; }
      let chunk = "";
      for (const ch of word) {
        if (chunk === "" || measureText(chunk + ch, font, size) <= limit) chunk += ch;
        else { lines.push(chunk); chunk = ch; }
      }
      current = chunk;
    }
    if (current !== "" || lines.length === 0) lines.push(current);
    else if (current === "") lines.push("");
  }
  if (lines.length === 0) lines.push("");
  return lines;
}

function formatGroupedInteger(digits: string): string {
  let out = "";
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ".";
    out += digits[i];
  }
  return out;
}

export function formatPtBrNumeric(raw: string): string {
  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPart = "0", fracPart] = unsigned.split(".");
  const grouped = formatGroupedInteger(intPart.replace(/^0+(?=\d)/, ""));
  const body = fracPart !== undefined ? `${grouped},${fracPart}` : grouped;
  return negative ? `-${body}` : body;
}

const NUMERIC_STRING = /^-?\d+(\.\d+)?$/;

/** Converte uma célula do modelo em texto de exibição em pt-BR. */
export function formatCell(cell: ExportCell | undefined): string {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "boolean") return cell ? "Sim" : "Não";
  if (typeof cell === "number") {
    if (!Number.isFinite(cell)) return "";
    if (Number.isInteger(cell)) return formatPtBrNumeric(String(cell));
    const plain = Math.abs(cell) < 1e21 ? String(cell) : cell.toFixed(2);
    if (plain.includes("e") || plain.includes("E")) return formatPtBrNumeric(cell.toFixed(2));
    return formatPtBrNumeric(plain);
  }
  if (typeof cell === "string") {
    if (cell === "undefined" || cell === "NaN" || cell === "[object Object]") return "";
    if (NUMERIC_STRING.test(cell)) return formatPtBrNumeric(cell);
    return cell;
  }
  return "";
}

function formatNumber(value: number): string {
  return Number(value.toFixed(2)).toString();
}

type TextColor = [number, number, number];

const COLOR_DARK: TextColor = [0.08, 0.1, 0.14];
const COLOR_MUTED: TextColor = [0.38, 0.42, 0.48];
const COLOR_HEADER_BG: TextColor = [0.9, 0.92, 0.95];
const COLOR_RULE: TextColor = [0.78, 0.81, 0.85];

function textOp(x: number, y: number, encodedText: string, font: FontKey, size: number, color: TextColor): string {
  const fontRef = font === "bold" ? "/F2" : "/F1";
  return `BT ${fontRef} ${formatNumber(size)} Tf ${formatNumber(color[0])} ${formatNumber(color[1])} ${formatNumber(color[2])} rg 1 0 0 1 ${formatNumber(x)} ${formatNumber(y)} Tm (${escapePdfString(encodedText)}) Tj ET`;
}

function lineOp(x1: number, y1: number, x2: number, y2: number, color: TextColor, width: number): string {
  return `${formatNumber(color[0])} ${formatNumber(color[1])} ${formatNumber(color[2])} RG ${formatNumber(width)} w ${formatNumber(x1)} ${formatNumber(y1)} m ${formatNumber(x2)} ${formatNumber(y2)} l S`;
}

function rectOp(x: number, y: number, width: number, height: number, color: TextColor): string {
  return `${formatNumber(color[0])} ${formatNumber(color[1])} ${formatNumber(color[2])} rg ${formatNumber(x)} ${formatNumber(y)} ${formatNumber(width)} ${formatNumber(height)} re f`;
}

type ColumnLayout = { x: number; width: number };

function computeColumns(columns: string[], columnWidths: number[] | undefined): ColumnLayout[] {
  const count = columns.length;
  if (count === 0) return [];
  let weights: number[];
  if (Array.isArray(columnWidths) && columnWidths.length === count && columnWidths.every((w) => typeof w === "number" && Number.isFinite(w) && w > 0)) {
    weights = columnWidths.map((w) => w);
  } else {
    weights = new Array<number>(count).fill(1);
  }
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;
  const layouts: ColumnLayout[] = [];
  let x = MARGIN_X;
  for (let i = 0; i < count; i += 1) {
    const width = (weights[i]! / totalWeight) * CONTENT_WIDTH;
    layouts.push({ x, width });
    x += width;
  }
  return layouts;
}

function findReferenceYear(model: ExportWorkbookModel): string | undefined {
  const extra = model as ExportWorkbookModel & { referenceYear?: string | number; anoReferencia?: string | number };
  for (const candidate of [extra.referenceYear, extra.anoReferencia]) {
    if (candidate !== undefined && candidate !== null) {
      const match = String(candidate).match(/(\d{4})/);
      if (match) return match[1];
    }
  }
  for (const sheet of model.sheets) {
    for (const row of sheet.rows) {
      if (!row || row.length < 2) continue;
      const label = formatCell(row[0]).trim();
      if (/^(ano|data) de refer[eê]ncia$/i.test(label)) {
        const match = formatCell(row[1]).match(/(\d{4})/);
        if (match) return match[1];
      }
    }
  }
  return undefined;
}

function pdfDate(date: Date): string {
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `D:${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}+00'00'`;
}

/**
 * Gera o relatório PDF A4 do workbook. Observação: relatório PDF A4 (não é
 * PDF/A certificado — PDF/A exigirá embutir fonte TTF e output intent).
 */
export function buildReportPdf(model: ExportWorkbookModel): Uint8Array {
  const titleText = toWinAnsiText(model.title ?? "");
  const disclaimerText = toWinAnsiText(model.disclaimer ?? "");
  const referenceYear = findReferenceYear(model);
  const engineVersion = typeof model.engineVersion === "string" && model.engineVersion.trim() !== ""
    ? toWinAnsiText(model.engineVersion.trim())
    : undefined;

  // ---- Cabeçalho (igual em todas as páginas) ----
  const titleLines = wrapText(titleText, "bold", 14, CONTENT_WIDTH);
  const disclaimerLines = disclaimerText === "" ? [] : wrapText(disclaimerText, "regular", 7.5, CONTENT_WIDTH);
  const headerOps: string[] = [];
  let headerCursor = PAGE_HEIGHT - 44;
  for (const line of titleLines) {
    headerOps.push(textOp(MARGIN_X, headerCursor, line, "bold", 14, COLOR_DARK));
    headerCursor -= 17;
  }
  if (disclaimerLines.length > 0) {
    headerCursor -= 2;
    for (const line of disclaimerLines) {
      headerOps.push(textOp(MARGIN_X, headerCursor, line, "regular", 7.5, COLOR_MUTED));
      headerCursor -= 9.5;
    }
  }
  const headerRuleY = headerCursor + 2;
  headerOps.push(lineOp(MARGIN_X, headerRuleY, PAGE_WIDTH - MARGIN_X, headerRuleY, COLOR_RULE, 0.75));
  const contentTop = headerRuleY - 14;

  // ---- Rodapé base ----
  const footerParts: string[] = [];
  if (referenceYear) footerParts.push(`Ano de referência: ${referenceYear}`);
  if (engineVersion) footerParts.push(`engineVersion: ${engineVersion}`);

  // ---- Layout em duas passadas: primeiro corpo das páginas ----
  const pages: string[][] = [];
  let ops: string[] = [];
  let cursorY = contentTop;
  pages.push(ops);

  function newPage(): void {
    ops = [];
    pages.push(ops);
    cursorY = contentTop;
  }

  function drawColumnHeader(columns: string[], layouts: ColumnLayout[]): void {
    const wrapped = columns.map((column, index) => {
      const layout = layouts[index]!;
      const available = Math.max(1, layout.width - CELL_PAD_X * 2);
      return wrapText(toWinAnsiText(column), "bold", HEADER_FONT_SIZE, available);
    });
    const maxLines = Math.max(1, ...wrapped.map((lines) => lines.length));
    const headerHeight = maxLines * HEADER_LINE_HEIGHT + 6;
    ops.push(rectOp(MARGIN_X, cursorY - headerHeight, CONTENT_WIDTH, headerHeight, COLOR_HEADER_BG));
    wrapped.forEach((lines, index) => {
      const layout = layouts[index]!;
      lines.forEach((line, lineIndex) => {
        const baseline = cursorY - 3 - HEADER_FONT_SIZE + (0) - lineIndex * HEADER_LINE_HEIGHT - 0.5;
        ops.push(textOp(layout.x + CELL_PAD_X, baseline, line, "bold", HEADER_FONT_SIZE, COLOR_DARK));
      });
    });
    ops.push(lineOp(MARGIN_X, cursorY - headerHeight, PAGE_WIDTH - MARGIN_X, cursorY - headerHeight, COLOR_RULE, 0.75));
    cursorY -= headerHeight;
  }

  for (const sheet of model.sheets) {
    const columns = Array.isArray(sheet.columns) ? sheet.columns : [];
    const layouts = computeColumns(columns, sheet.columnWidths);
    const headingText = toWinAnsiText(sheet.name ?? "");
    const headingLines = wrapText(headingText, "bold", 11, CONTENT_WIDTH);

    // Pré-visualização da altura do cabeçalho da tabela para decidir quebra.
    const headerWrapped = columns.map((column, index) => {
      const layout = layouts[index]!;
      return wrapText(toWinAnsiText(column), "bold", HEADER_FONT_SIZE, Math.max(1, layout.width - CELL_PAD_X * 2));
    });
    const headerMaxLines = Math.max(1, ...headerWrapped.map((lines) => lines.length));
    const tableHeaderHeight = headerMaxLines * HEADER_LINE_HEIGHT + 6;
    const headingHeight = headingLines.length * 15 + 6;

    if (cursorY - (headingHeight + tableHeaderHeight + BODY_LINE_HEIGHT * 2 + ROW_PAD_Y) < BOTTOM_LIMIT) {
      newPage();
    }

    for (const line of headingLines) {
      ops.push(textOp(MARGIN_X, cursorY - 11, line, "bold", 11, COLOR_DARK));
      cursorY -= 15;
    }
    cursorY -= 2;
    if (layouts.length > 0) drawColumnHeader(columns, layouts);

    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    for (const row of rows) {
      const cellLines: string[][] = layouts.map((layout, index) => {
        const cell = Array.isArray(row) ? row[index] : undefined;
        const encoded = toWinAnsiText(formatCell(cell));
        return wrapText(encoded, "regular", BODY_FONT_SIZE, Math.max(1, layout.width - CELL_PAD_X * 2));
      });
      const remaining = cellLines.map((lines) => lines.slice());
      let first = true;
      let remainingMax = Math.max(1, ...remaining.map((lines) => lines.length));
      while (remainingMax > 0) {
        const available = cursorY - BOTTOM_LIMIT;
        const capacity = Math.floor((available - ROW_PAD_Y * 2) / BODY_LINE_HEIGHT);
        if (capacity < 1) {
          newPage();
          if (layouts.length > 0) drawColumnHeader(columns, layouts);
          continue;
        }
        const take = Math.min(remainingMax, capacity);
        if (!first && cursorY === contentTop) {
          // Não deveria ocorrer: cabeçalho já foi desenhado ao abrir a página.
        }
        for (let columnIndex = 0; columnIndex < layouts.length; columnIndex += 1) {
          const layout = layouts[columnIndex]!;
          const lines = remaining[columnIndex]!;
          for (let lineIndex = 0; lineIndex < take; lineIndex += 1) {
            const line = lines[lineIndex];
            if (line === undefined || line === "") continue;
            const baseline = cursorY - ROW_PAD_Y - BODY_FONT_SIZE - lineIndex * BODY_LINE_HEIGHT + 1;
            ops.push(textOp(layout.x + CELL_PAD_X, baseline, line, "regular", BODY_FONT_SIZE, COLOR_DARK));
          }
          remaining[columnIndex] = lines.slice(take);
        }
        cursorY -= take * BODY_LINE_HEIGHT + ROW_PAD_Y * 2;
        ops.push(lineOp(MARGIN_X, cursorY, PAGE_WIDTH - MARGIN_X, cursorY, [0.88, 0.9, 0.93], 0.4));
        remainingMax -= take;
        first = false;
        if (remainingMax > 0) {
          newPage();
          if (layouts.length > 0) drawColumnHeader(columns, layouts);
        }
      }
    }
    cursorY -= 10;
  }

  const totalPages = pages.length;

  // ---- Montagem dos objetos PDF ----
  const objectBodies: string[] = [];
  const setObject = (id: number, body: string): void => { objectBodies[id] = body; };

  setObject(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const pageKids = pages.map((_, index) => `${6 + index * 2} 0 R`).join(" ");
  setObject(2, `<< /Type /Pages /Kids [${pageKids}] /Count ${totalPages} >>`);
  setObject(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  setObject(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const infoTitle = escapePdfString(titleText.replace(/\n/g, " "));
  const infoSubject = escapePdfString(disclaimerText.replace(/\n/g, " "));
  setObject(5, `<< /Title (${infoTitle}) /Author (PlanilhaGov) /Producer (PlanilhaGov engine) /Subject (${infoSubject}) /CreationDate (${pdfDate(new Date())}) >>`);

  pages.forEach((bodyOps, index) => {
    const pageId = 6 + index * 2;
    const contentId = pageId + 1;
    const pageNumber = index + 1;

    const footerOps: string[] = [];
    const footerBaseline = 26;
    const footerLeft = footerParts.join(" · ");
    if (footerLeft !== "") {
      footerOps.push(textOp(MARGIN_X, footerBaseline, footerLeft, "regular", 7.5, COLOR_MUTED));
    }
    const pageLabel = `Página ${pageNumber} de ${totalPages}`;
    const pageLabelWidth = measureText(pageLabel, "regular", 7.5);
    footerOps.push(textOp(PAGE_WIDTH - MARGIN_X - pageLabelWidth, footerBaseline, pageLabel, "regular", 7.5, COLOR_MUTED));
    footerOps.push(lineOp(MARGIN_X, 36, PAGE_WIDTH - MARGIN_X, 36, COLOR_RULE, 0.5));

    const streamContent = [...headerOps, ...bodyOps, ...footerOps].join("\n") + "\n";
    const streamBytes = Buffer.byteLength(streamContent, "latin1");
    setObject(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    setObject(contentId, `<< /Length ${streamBytes} >>\nstream\n${streamContent}endstream`);
  });

  // ---- Serialização com offsets de bytes ----
  const chunks: Buffer[] = [];
  let byteLength = 0;
  const pushChunk = (text: string): void => {
    const buffer = Buffer.from(text, "latin1");
    chunks.push(buffer);
    byteLength += buffer.length;
  };

  pushChunk("%PDF-1.4\n");
  const offsets: number[] = new Array<number>(objectBodies.length).fill(0);
  for (let id = 1; id < objectBodies.length; id += 1) {
    const body = objectBodies[id];
    if (body === undefined) continue;
    offsets[id] = byteLength;
    pushChunk(`${id} 0 obj\n${body}\nendobj\n`);
  }
  const xrefOffset = byteLength;
  const xrefLines: string[] = ["xref", `0 ${objectBodies.length}`];
  xrefLines.push("0000000000 65535 f ");
  for (let id = 1; id < objectBodies.length; id += 1) {
    xrefLines.push(`${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n `);
  }
  const xrefBody = xrefLines.map((line) => `${line}\n`).join("");
  pushChunk(xrefBody);
  pushChunk(`trailer\n<< /Size ${objectBodies.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const merged = Buffer.concat(chunks);
  return new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
}
