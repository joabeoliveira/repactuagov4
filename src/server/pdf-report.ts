/**
 * Relatório PDF A4 gerado a partir do mesmo ExportWorkbookModel usado no XLSX.
 *
 * Aproximação de PDF/A-2b (NÃO certificado — não há validação veraPDF neste
 * ambiente):
 * - PDF 1.7, sem criptografia e sem transparência;
 * - fontes DejaVu Sans / DejaVu Sans Bold embutidas (FontFile2, FlateDecode,
 *   Type0/CIDFontType2 Identity-H) com ToUnicode CMap e CIDSet;
 * - metadados XMP (dc:title, dc:creator, xmp:CreateDate, pdf:Producer) e Info
 *   coerente;
 * - /Lang (pt-BR) no catálogo e /ID no trailer;
 * - OutputIntent sRGB (/S /GTS_PDFA1) quando o perfil ICC está disponível em
 *   assets/icc (perfil sRGB gerado localmente com LittleCMS, licença MIT).
 *
 * Pendente para conformidade declarada: validação com veraPDF e, se exigido,
 * declaração pdfaid no XMP. Sem validador PDF/A no host, o relatório não deve
 * ser anunciado como PDF/A certificado.
 *
 * Escritor PDF minimalista em TypeScript puro, sem dependências de runtime
 * além da biblioteca padrão do Node (fs/zlib/crypto). O layout faz duas
 * passadas para calcular o total de páginas exibido no rodapé ("Página X de Y").
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import type { ExportCell, ExportWorkbookModel } from "./export-model";

export const PDF_REPORT_DISCLAIMER =
  "Relatório PDF A4 com fonte TTF embutida, ToUnicode, metadados XMP e OutputIntent sRGB (não é PDF/A certificado — validação veraPDF pendente)";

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
// Mantidas como fallback caso a fonte TTF não possa ser lida.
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

const WINANSI_BYTE_TO_UNICODE: Record<number, string> = {};
for (const [unicode, byte] of Object.entries(WINANSI_SPECIAL)) {
  WINANSI_BYTE_TO_UNICODE[Number(byte)] = String.fromCodePoint(Number(unicode));
}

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

/**
 * Normaliza texto para o relatório mantendo Unicode (a fonte TTF embutida cobre
 * o repertório latino e pontuação tipográfica). Aplica as mesmas transliterações
 * de `toWinAnsiText` para preservar exatamente o conteúdo exibido antes.
 */
function toReportText(text: string): string {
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
    if (cp >= 32 && cp <= 126) { out += ch; continue; }
    if (cp >= 160 && cp <= 255) { out += ch; continue; }
    if (WINANSI_SPECIAL[cp] !== undefined) { out += ch; continue; }
    out += "?";
  }
  return out;
}

function escapePdfString(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

// ---------------------------------------------------------------------------
// Leitor TTF mínimo (cmap, hmtx, head, hhea, OS/2) para incorporar a fonte
// ---------------------------------------------------------------------------

type TableRecord = { offset: number; length: number };

type ParsedFont = {
  data: Buffer;
  unitsPerEm: number;
  bbox: [number, number, number, number];
  ascent: number;
  descent: number;
  capHeight: number;
  glyphCount: number;
  lookup: (codePoint: number) => number;
  widthUnits: (glyphId: number) => number;
};

function readTableDirectory(data: Buffer): Map<string, TableRecord> {
  const tables = new Map<string, TableRecord>();
  if (data.length < 12) return tables;
  const numTables = data.readUInt16BE(4);
  for (let i = 0; i < numTables; i += 1) {
    const record = 12 + i * 16;
    if (record + 16 > data.length) break;
    const tag = data.toString("latin1", record, record + 4);
    const offset = data.readUInt32BE(record + 8);
    const length = data.readUInt32BE(record + 12);
    if (offset + length <= data.length) tables.set(tag, { offset, length });
  }
  return tables;
}

function createCmapLookup(data: Buffer, tables: Map<string, TableRecord>): (codePoint: number) => number {
  const cmap = tables.get("cmap");
  if (!cmap) return () => 0;
  const base = cmap.offset;
  if (base + 4 > data.length) return () => 0;
  const numSubtables = data.readUInt16BE(base + 2);
  let best: { offset: number; format: number; priority: number } | undefined;
  for (let i = 0; i < numSubtables; i += 1) {
    const record = base + 4 + i * 8;
    if (record + 8 > data.length) break;
    const platformId = data.readUInt16BE(record);
    const encodingId = data.readUInt16BE(record + 2);
    const subtableOffset = base + data.readUInt32BE(record + 4);
    if (subtableOffset + 2 > data.length) continue;
    const format = data.readUInt16BE(subtableOffset);
    let priority: number | undefined;
    if (format === 12) {
      if (platformId === 3 && encodingId === 10) priority = 0;
      else if (platformId === 0) priority = 1;
      else priority = 2;
    } else if (format === 4) {
      if (platformId === 3 && encodingId === 1) priority = 3;
      else if (platformId === 0) priority = 4;
      else priority = 5;
    }
    if (priority !== undefined && (best === undefined || priority < best.priority)) {
      best = { offset: subtableOffset, format, priority };
    }
  }
  if (!best) return () => 0;

  if (best.format === 12) {
    const sub = best.offset;
    if (sub + 16 > data.length) return () => 0;
    const numGroups = data.readUInt32BE(sub + 12);
    return (codePoint: number): number => {
      let lo = 0;
      let hi = numGroups - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const pos = sub + 16 + mid * 12;
        if (pos + 12 > data.length) return 0;
        const start = data.readUInt32BE(pos);
        const end = data.readUInt32BE(pos + 4);
        if (codePoint < start) hi = mid - 1;
        else if (codePoint > end) lo = mid + 1;
        else {
          const gid = data.readUInt32BE(pos + 8) + (codePoint - start);
          return gid > 0xffff ? 0 : gid;
        }
      }
      return 0;
    };
  }

  // format 4 (BMP)
  const sub = best.offset;
  if (sub + 14 > data.length) return () => 0;
  const segCountX2 = data.readUInt16BE(sub + 6);
  const segCount = segCountX2 / 2;
  const endCodesOffset = sub + 14;
  const startCodesOffset = endCodesOffset + segCountX2 + 2;
  const idDeltaOffset = startCodesOffset + segCountX2;
  const idRangeOffsetOffset = idDeltaOffset + segCountX2;
  return (codePoint: number): number => {
    if (codePoint < 0 || codePoint > 0xffff) return 0;
    let lo = 0;
    let hi = segCount - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const endPos = endCodesOffset + mid * 2;
      if (endPos + 2 > data.length) return 0;
      const endCode = data.readUInt16BE(endPos);
      if (codePoint > endCode) lo = mid + 1;
      else {
        const startCode = data.readUInt16BE(startCodesOffset + mid * 2);
        if (codePoint < startCode) return 0;
        const idDelta = data.readInt16BE(idDeltaOffset + mid * 2);
        const rangeOffset = data.readUInt16BE(idRangeOffsetOffset + mid * 2);
        if (rangeOffset === 0) return (codePoint + idDelta) & 0xffff;
        const glyphPos = idRangeOffsetOffset + mid * 2 + rangeOffset + (codePoint - startCode) * 2;
        if (glyphPos + 2 > data.length) return 0;
        let gid = data.readUInt16BE(glyphPos);
        if (gid !== 0) gid = (gid + idDelta) & 0xffff;
        return gid;
      }
    }
    return 0;
  };
}

function parseFont(data: Buffer): ParsedFont {
  const tables = readTableDirectory(data);
  const head = tables.get("head");
  const hhea = tables.get("hhea");
  const maxp = tables.get("maxp");
  const hmtx = tables.get("hmtx");
  const unitsPerEm = head && head.offset + 20 <= data.length ? data.readUInt16BE(head.offset + 18) : 1000;
  const scale = unitsPerEm > 0 ? 1000 / unitsPerEm : 1;
  const scaleRound = (value: number): number => Math.round(value * scale);
  const bbox: [number, number, number, number] = head && head.offset + 44 <= data.length
    ? [
        scaleRound(data.readInt16BE(head.offset + 36)),
        scaleRound(data.readInt16BE(head.offset + 38)),
        scaleRound(data.readInt16BE(head.offset + 40)),
        scaleRound(data.readInt16BE(head.offset + 42)),
      ]
    : [-1000, -300, 3000, 1000];
  const ascent = hhea && hhea.offset + 8 <= data.length
    ? scaleRound(data.readInt16BE(hhea.offset + 4))
    : 800;
  const descent = hhea && hhea.offset + 8 <= data.length
    ? scaleRound(data.readInt16BE(hhea.offset + 6))
    : -200;
  const glyphCount = maxp && maxp.offset + 6 <= data.length ? data.readUInt16BE(maxp.offset + 4) : 0;
  const numberOfHMetrics = hhea && hhea.offset + 36 <= data.length
    ? data.readUInt16BE(hhea.offset + 34)
    : 0;
  let capHeight = Math.round(ascent * 0.7);
  const os2 = tables.get("OS/2");
  if (os2 && os2.length >= 90 && data.readUInt16BE(os2.offset) >= 2) {
    const rawCapHeight = data.readInt16BE(os2.offset + 88);
    if (rawCapHeight > 0) capHeight = scaleRound(rawCapHeight);
  }
  const lookup = createCmapLookup(data, tables);
  const widthUnits = (glyphId: number): number => {
    if (!hmtx || numberOfHMetrics <= 0) return 0;
    const index = Math.min(Math.max(0, glyphId), numberOfHMetrics - 1);
    const pos = hmtx.offset + index * 4;
    if (pos + 2 > data.length) return 0;
    return Math.round(data.readUInt16BE(pos) * scale);
  };
  return {
    data,
    unitsPerEm,
    bbox,
    ascent,
    descent,
    capHeight,
    glyphCount,
    lookup,
    widthUnits,
  };
}

function resolveAsset(relativeCandidates: string[]): string | undefined {
  for (const candidate of relativeCandidates) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

const fontFileCache = new Map<FontKey, ParsedFont>();

function loadFontFile(font: FontKey): ParsedFont {
  const cached = fontFileCache.get(font);
  if (cached) return cached;
  const filename = font === "bold" ? "DejaVuSans-Bold.ttf" : "DejaVuSans.ttf";
  const urlPath = (() => {
    try {
      return decodeURIComponent(new URL(`../../assets/fonts/${filename}`, import.meta.url).pathname);
    } catch {
      return undefined;
    }
  })();
  const candidates = [
    join(process.cwd(), "assets", "fonts", filename),
    ...(urlPath ? [urlPath] : []),
  ];
  const resolved = resolveAsset(candidates);
  if (!resolved) {
    throw new Error(`Fonte TTF não encontrada para o relatório PDF: ${candidates.join(", ")}`);
  }
  const parsed = parseFont(readFileSync(resolved));
  fontFileCache.set(font, parsed);
  return parsed;
}

let iccFileCache: Buffer | null | undefined;

function loadSrgbIcc(): Buffer | undefined {
  if (iccFileCache !== undefined) return iccFileCache ?? undefined;
  const filename = "sRGB-IEC61966-2.1-lcms.icc";
  const urlPath = (() => {
    try {
      return decodeURIComponent(new URL(`../../assets/icc/${filename}`, import.meta.url).pathname);
    } catch {
      return undefined;
    }
  })();
  const candidates = [
    join(process.cwd(), "assets", "icc", filename),
    ...(urlPath ? [urlPath] : []),
  ];
  const resolved = resolveAsset(candidates);
  if (!resolved) {
    iccFileCache = null;
    return undefined;
  }
  iccFileCache = readFileSync(resolved);
  return iccFileCache;
}

// ---------------------------------------------------------------------------
// Estado por relatório: glifos usados e métricas da fonte
// ---------------------------------------------------------------------------

type FontUsageState = {
  font: ParsedFont;
  used: Map<number, string>;
  fallbackWidth: number;
};

type ReportFonts = Record<FontKey, FontUsageState>;

let activeFonts: ReportFonts | undefined;

function getReportFonts(): ReportFonts {
  if (!activeFonts) {
    activeFonts = {
      regular: { font: loadFontFile("regular"), used: new Map(), fallbackWidth: 556 },
      bold: { font: loadFontFile("bold"), used: new Map(), fallbackWidth: 500 },
    };
  }
  return activeFonts;
}

function charWidth(code: number, fontKey: FontKey): number {
  let cp = code;
  if (cp >= 0x80 && cp <= 0x9f) {
    const mapped = WINANSI_BYTE_TO_UNICODE[cp];
    if (mapped) cp = mapped.codePointAt(0) ?? cp;
  }
  try {
    const state = getReportFonts()[fontKey];
    const gid = state.font.lookup(cp);
    if (gid !== 0) return state.font.widthUnits(gid) || state.fallbackWidth;
    const fallbackTable = fontKey === "bold" ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
    return fallbackTable[code] ?? state.fallbackWidth;
  } catch {
    const table = fontKey === "bold" ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
    return table[code] ?? (fontKey === "bold" ? 500 : 556);
  }
}

/**
 * Codifica o texto em GIDs de 2 bytes (Identity-H) e registra os glifos usados
 * para montar /W, CIDSet e o ToUnicode CMap.
 */
function encodeTextForFont(text: string, fontKey: FontKey): string {
  const state = getReportFonts()[fontKey];
  let hex = "";
  for (const ch of text) {
    let codePoint = ch.codePointAt(0) ?? 0x3f;
    let glyphId = state.font.lookup(codePoint);
    if (glyphId === 0) {
      codePoint = 0x3f;
      glyphId = state.font.lookup(codePoint);
    }
    if (glyphId === 0 || glyphId > 0xffff) {
      // Não deveria ocorrer com DejaVu; mantém .notdef para não corromper o fluxo.
      glyphId = 0;
    }
    hex += glyphId.toString(16).toUpperCase().padStart(4, "0");
    if (!state.used.has(glyphId)) state.used.set(glyphId, String.fromCodePoint(codePoint));
  }
  return hex;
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
  if (typeof cell === "object" && "value" in cell) {
    return formatCell(cell.value);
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

function textOp(x: number, y: number, text: string, font: FontKey, size: number, color: TextColor): string {
  const fontRef = font === "bold" ? "/F2" : "/F1";
  const encodedHex = encodeTextForFont(text, font);
  return `BT ${fontRef} ${formatNumber(size)} Tf ${formatNumber(color[0])} ${formatNumber(color[1])} ${formatNumber(color[2])} rg 1 0 0 1 ${formatNumber(x)} ${formatNumber(y)} Tm <${encodedHex}> Tj ET`;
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

function findOrgHeader(model: ExportWorkbookModel): { organizationName?: string; uasg?: string } | undefined {
  let organizationName = model.orgHeader?.organizationName?.trim() || "";
  let uasg = model.orgHeader?.uasg?.trim() || "";
  if (!organizationName || !uasg) {
    const summary = model.sheets.find((sheet) => /resumo geral/i.test(sheet.name)) ?? model.sheets[0];
    for (const row of summary?.rows ?? []) {
      if (!row || row.length < 2) continue;
      const label = formatCell(row[0]).trim();
      const value = formatCell(row[1]).trim();
      if (!value) continue;
      if (!organizationName && /^[oó]rg[aã]o(\s*\/\s*entidade)?$/i.test(label)) organizationName = value;
      if (!uasg && /^uasg$/i.test(label)) uasg = value;
    }
  }
  if (!organizationName && !uasg) return undefined;
  return {
    ...(organizationName ? { organizationName } : {}),
    ...(uasg ? { uasg } : {}),
  };
}

function pdfDate(date: Date): string {
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `D:${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}+00'00'`;
}

function xmpDate(date: Date): string {
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}Z`;
}

function pdfTextString(text: string): string {
  const normalized = text.replace(/\r?\n/g, " ");
  let ascii = true;
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code < 32 || code > 126) { ascii = false; break; }
  }
  if (ascii) return `(${escapePdfString(normalized)})`;
  let hex = "FEFF";
  for (let i = 0; i < normalized.length; i += 1) {
    hex += normalized.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
  }
  return `<${hex}>`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function utf16BeHex(text: string): string {
  let hex = "";
  for (let i = 0; i < text.length; i += 1) {
    hex += text.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
  }
  return hex;
}

function buildToUnicodeCmap(used: Map<number, string>): string {
  const entries = [...used.entries()].sort((a, b) => a[0] - b[0]);
  const lines: string[] = [
    "/CIDInit /ProcSet findresource begin",
    "12 dict begin",
    "begincmap",
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
    "/CMapName /Adobe-Identity-UCS def",
    "/CMapType 2 def",
    "1 begincodespacerange",
    "<0000> <FFFF>",
    "endcodespacerange",
  ];
  for (let i = 0; i < entries.length; i += 100) {
    const chunk = entries.slice(i, i + 100);
    lines.push(`${chunk.length} beginbfchar`);
    for (const [gid, unicode] of chunk) {
      lines.push(`<${gid.toString(16).toUpperCase().padStart(4, "0")}> <${utf16BeHex(unicode)}>`);
    }
    lines.push("endbfchar");
  }
  lines.push(
    "endcmap",
    "CMapName currentdict /CMap defineresource pop",
    "end",
    "end",
  );
  return lines.join("\n") + "\n";
}

function buildWidthsArray(used: Map<number, string>, font: ParsedFont): string {
  const gids = [...used.keys()].sort((a, b) => a - b);
  const parts: string[] = [];
  let index = 0;
  while (index < gids.length) {
    const start = gids[index]!;
    const widths: string[] = [];
    let previous = start;
    while (index < gids.length) {
      const gid = gids[index]!;
      if (gid !== start && gid !== previous + 1) break;
      widths.push(formatNumber(font.widthUnits(gid)));
      previous = gid;
      index += 1;
    }
    parts.push(`${start} [${widths.join(" ")}]`);
  }
  return `[${parts.join(" ")}]`;
}

function buildCidSet(used: Map<number, string>): Buffer {
  let maxGid = 0;
  for (const gid of used.keys()) if (gid > maxGid) maxGid = gid;
  const bytes = Buffer.alloc(Math.floor(maxGid / 8) + 1);
  for (const gid of used.keys()) {
    if (gid === 0) continue;
    const byteIndex = gid >> 3;
    const bit = 7 - (gid & 7);
    bytes[byteIndex] = (bytes[byteIndex] ?? 0) | (1 << bit);
  }
  return bytes;
}

function makeStream(dictEntries: string, data: Buffer): Buffer {
  const dict = dictEntries === "" ? `<< /Length ${data.length} >>` : `<< /Length ${data.length} ${dictEntries} >>`;
  return Buffer.concat([
    Buffer.from(`${dict}\nstream\n`, "latin1"),
    data,
    Buffer.from("\nendstream", "latin1"),
  ]);
}

/**
 * Gera o relatório PDF A4 do workbook. Ver o cabeçalho do arquivo para o que
 * foi atendido do PDF/A-2b e o que segue pendente (validação veraPDF).
 */
export function buildReportPdf(model: ExportWorkbookModel): Uint8Array {
  getReportFonts();
  activeFonts = {
    regular: { font: loadFontFile("regular"), used: new Map(), fallbackWidth: 556 },
    bold: { font: loadFontFile("bold"), used: new Map(), fallbackWidth: 500 },
  };

  const titleText = toReportText(model.title ?? "");
  const disclaimerText = toReportText(model.disclaimer ?? "");
  const orgHeader = findOrgHeader(model);
  const orgHeaderParts: string[] = [];
  if (orgHeader?.organizationName) orgHeaderParts.push(orgHeader.organizationName);
  if (orgHeader?.uasg) orgHeaderParts.push(`UASG ${orgHeader.uasg}`);
  const orgHeaderText = orgHeaderParts.length > 0 ? toReportText(orgHeaderParts.join(" · ")) : "";
  const referenceYear = findReferenceYear(model);
  const engineVersion = typeof model.engineVersion === "string" && model.engineVersion.trim() !== ""
    ? toReportText(model.engineVersion.trim())
    : undefined;

  // ---- Cabeçalho (igual em todas as páginas) ----
  const titleLines = wrapText(titleText, "bold", 14, CONTENT_WIDTH);
  const orgHeaderLines = orgHeaderText === "" ? [] : wrapText(orgHeaderText, "bold", 9, CONTENT_WIDTH);
  const disclaimerLines = disclaimerText === "" ? [] : wrapText(disclaimerText, "regular", 7.5, CONTENT_WIDTH);
  const headerOps: string[] = [];
  let headerCursor = PAGE_HEIGHT - 44;
  for (const line of titleLines) {
    headerOps.push(textOp(MARGIN_X, headerCursor, line, "bold", 14, COLOR_DARK));
    headerCursor -= 17;
  }
  if (orgHeaderLines.length > 0) {
    for (const line of orgHeaderLines) {
      headerOps.push(textOp(MARGIN_X, headerCursor, line, "bold", 9, COLOR_DARK));
      headerCursor -= 11.5;
    }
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
      return wrapText(toReportText(column), "bold", HEADER_FONT_SIZE, available);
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
    const headingText = toReportText(sheet.name ?? "");
    const headingLines = wrapText(headingText, "bold", 11, CONTENT_WIDTH);

    // Pré-visualização da altura do cabeçalho da tabela para decidir quebra.
    const headerWrapped = columns.map((column, index) => {
      const layout = layouts[index]!;
      return wrapText(toReportText(column), "bold", HEADER_FONT_SIZE, Math.max(1, layout.width - CELL_PAD_X * 2));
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
        const normalized = toReportText(formatCell(cell));
        return wrapText(normalized, "regular", BODY_FONT_SIZE, Math.max(1, layout.width - CELL_PAD_X * 2));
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

  // ---- Conteúdo de cada página (inclui rodapé, que também usa glifos) ----
  const pageStreams: string[] = [];
  pages.forEach((bodyOps, index) => {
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
    pageStreams.push([...headerOps, ...bodyOps, ...footerOps].join("\n") + "\n");
  });

  // ---- Montagem dos objetos PDF ----
  const fonts = getReportFonts();
  const now = new Date();
  const creationDate = pdfDate(now);
  const xmpCreationDate = xmpDate(now);
  const titleRaw = (model.title ?? "").replace(/\r?\n/g, " ").trim();
  const subjectRaw = (model.disclaimer ?? "").replace(/\r?\n/g, " ").trim();
  const documentTitle = titleRaw !== "" ? titleRaw : "Relatório PlanilhaGov";
  const documentSubject = subjectRaw !== "" ? subjectRaw : PDF_REPORT_DISCLAIMER;

  const objects: Array<Buffer | string> = [];
  const addObject = (body: Buffer | string): number => {
    objects.push(body);
    return objects.length;
  };
  const setObject = (id: number, body: Buffer | string): void => {
    objects[id - 1] = body;
  };

  const catalogId = addObject("");
  const pagesId = addObject("");

  const infoId = addObject(
    `<< /Title ${pdfTextString(documentTitle)} /Author (PlanilhaGov) /Subject ${pdfTextString(documentSubject)} /Creator (PlanilhaGov) /Producer (PlanilhaGov engine) /CreationDate (${creationDate}) /ModDate (${creationDate}) >>`,
  );

  const xmp = [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="PlanilhaGov engine">',
    ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '  <rdf:Description rdf:about=""',
    '    xmlns:dc="http://purl.org/dc/elements/1.1/"',
    '    xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
    '    xmlns:pdf="http://ns.adobe.com/pdf/1.3/">',
    `   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(documentTitle)}</rdf:li></rdf:Alt></dc:title>`,
    `   <dc:creator><rdf:Seq><rdf:li>PlanilhaGov</rdf:li></rdf:Seq></dc:creator>`,
    `   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(documentSubject)}</rdf:li></rdf:Alt></dc:description>`,
    `   <xmp:CreatorTool>PlanilhaGov engine</xmp:CreatorTool>`,
    `   <xmp:CreateDate>${xmpCreationDate}</xmp:CreateDate>`,
    `   <xmp:ModifyDate>${xmpCreationDate}</xmp:ModifyDate>`,
    `   <xmp:MetadataDate>${xmpCreationDate}</xmp:MetadataDate>`,
    `   <pdf:Producer>PlanilhaGov engine</pdf:Producer>`,
    `   <pdf:PDFVersion>1.7</pdf:PDFVersion>`,
    '  </rdf:Description>',
    ' </rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join("\n");
  const metadataId = addObject(
    makeStream("/Type /Metadata /Subtype /XML", Buffer.from(xmp, "utf8")),
  );

  // OutputIntent sRGB (perfil ICC gerado localmente, licença MIT).
  let outputIntentId: number | undefined;
  const iccProfile = loadSrgbIcc();
  if (iccProfile) {
    const iccId = addObject(makeStream("/N 3", iccProfile));
    outputIntentId = addObject(
      `<< /Type /OutputIntent /S /GTS_PDFA1 /OutputConditionIdentifier (sRGB IEC61966-2.1) /OutputCondition (sRGB IEC61966-2.1) /RegistryName (http://www.color.org) /Info (sRGB IEC61966-2.1) /DestOutputProfile ${iccId} 0 R >>`,
    );
  }

  function addFontObjects(fontKey: FontKey, baseName: string): number {
    const state = fonts[fontKey];
    const font = state.font;
    const compressed = deflateSync(font.data);
    const fontFileId = addObject(
      makeStream(`/Filter /FlateDecode /Length1 ${font.data.length}`, compressed),
    );
    const cidSetId = addObject(makeStream("", buildCidSet(state.used)));
    const descriptorId = addObject(
      `<< /Type /FontDescriptor /FontName /${baseName} /Flags 4 /FontBBox [${font.bbox.join(" ")}] /ItalicAngle 0 /Ascent ${font.ascent} /Descent ${font.descent} /CapHeight ${font.capHeight} /StemV 80 /FontFile2 ${fontFileId} 0 R /CIDSet ${cidSetId} 0 R >>`,
    );
    const widths = buildWidthsArray(state.used, font);
    const cidFontId = addObject(
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${baseName} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptorId} 0 R /CIDToGIDMap /Identity /DW 1000 /W ${widths} >>`,
    );
    const toUnicodeId = addObject(
      makeStream("", Buffer.from(buildToUnicodeCmap(state.used), "latin1")),
    );
    return addObject(
      `<< /Type /Font /Subtype /Type0 /BaseFont /${baseName} /Encoding /Identity-H /DescendantFonts [${cidFontId} 0 R] /ToUnicode ${toUnicodeId} 0 R >>`,
    );
  }

  const regularFontId = addFontObjects("regular", "DejaVuSans");
  const boldFontId = addFontObjects("bold", "DejaVuSans-Bold");

  const pageIds: number[] = [];
  pageStreams.forEach((streamContent) => {
    const pageId = addObject("");
    pageIds.push(pageId);
    const contentId = addObject(makeStream("", Buffer.from(streamContent, "latin1")));
    setObject(
      pageId,
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
  });

  setObject(pagesId, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${totalPages} >>`);
  const catalogParts = [
    `/Type /Catalog`,
    `/Pages ${pagesId} 0 R`,
    `/Metadata ${metadataId} 0 R`,
    `/Lang (pt-BR)`,
  ];
  if (outputIntentId !== undefined) catalogParts.push(`/OutputIntents [${outputIntentId} 0 R]`);
  setObject(catalogId, `<< ${catalogParts.join(" ")} >>`);

  // ---- Serialização com offsets de bytes ----
  const chunks: Buffer[] = [];
  let byteLength = 0;
  const pushChunk = (value: Buffer | string): void => {
    const buffer = typeof value === "string" ? Buffer.from(value, "latin1") : value;
    chunks.push(buffer);
    byteLength += buffer.length;
  };

  pushChunk("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n");
  const offsets: number[] = new Array<number>(objects.length + 1).fill(0);
  for (let id = 1; id <= objects.length; id += 1) {
    const body = objects[id - 1];
    if (body === undefined) continue;
    offsets[id] = byteLength;
    pushChunk(`${id} 0 obj\n`);
    pushChunk(body);
    pushChunk("\nendobj\n");
  }
  const xrefOffset = byteLength;
  const xrefLines: string[] = ["xref", `0 ${objects.length + 1}`, "0000000000 65535 f "];
  for (let id = 1; id <= objects.length; id += 1) {
    xrefLines.push(`${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n `);
  }
  pushChunk(xrefLines.map((line) => `${line}\n`).join(""));
  const documentId = createHash("md5")
    .update(`${documentTitle}|${creationDate}|${totalPages}`)
    .digest("hex")
    .toUpperCase();
  pushChunk(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R /ID [<${documentId}> <${documentId}>] >>\nstartxref\n${xrefOffset}\n%%EOF`,
  );

  const merged = Buffer.concat(chunks);
  return new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
}
