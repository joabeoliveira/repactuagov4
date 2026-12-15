import assert from "node:assert/strict";
import test from "node:test";
import { buildReportPdf, formatCell, formatPtBrNumeric, toWinAnsiText } from "../src/server/pdf-report";
import type { ExportWorkbookModel } from "../src/server/export-model";
import { POST as exportPlan } from "../src/app/api/export/xlsx/route";
import { createDemoInput } from "../src/app/demo-input";

// ---------------------------------------------------------------------------
// Extração de texto via ToUnicode (Identity-H / CIDFontType2) para os testes
// ---------------------------------------------------------------------------

function findObjectBody(raw: string, id: number): string | undefined {
  const match = new RegExp(`(?:^|\\n)${id} 0 obj\\n([\\s\\S]*?)\\nendobj`).exec(raw);
  return match?.[1];
}

function findObjectStream(raw: string, id: number): string | undefined {
  const body = findObjectBody(raw, id);
  if (!body) return undefined;
  const start = body.indexOf("stream\n");
  if (start < 0) return undefined;
  const end = body.lastIndexOf("\nendstream");
  if (end < start) return undefined;
  return body.slice(start + "stream\n".length, end);
}

function parseToUnicodeCmap(cmap: string): Map<number, string> {
  const map = new Map<number, string>();
  const blockRe = /(\d+) beginbfchar\n([\s\S]*?)endbfchar/g;
  let block: RegExpExecArray | null;
  while ((block = blockRe.exec(cmap)) !== null) {
    for (const line of (block[2] ?? "").split("\n")) {
      const entry = /^<([0-9A-Fa-f]+)>\s+<([0-9A-Fa-f]+)>/.exec(line.trim());
      if (!entry) continue;
      const gid = Number.parseInt(entry[1] ?? "", 16);
      const hex = entry[2] ?? "";
      let decoded = "";
      for (let i = 0; i + 4 <= hex.length; i += 4) {
        decoded += String.fromCharCode(Number.parseInt(hex.slice(i, i + 4), 16));
      }
      map.set(gid, decoded);
    }
  }
  return map;
}

function extractPdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const page = /\/Font << \/F1 (\d+) 0 R \/F2 (\d+) 0 R >>/.exec(raw);
  assert.ok(page, "recursos de fonte /F1 e /F2 não encontrados");
  const fontObjectIds: Record<string, number> = {
    F1: Number(page[1]),
    F2: Number(page[2]),
  };
  const cmaps: Record<string, Map<number, string>> = {};
  for (const key of ["F1", "F2"]) {
    const fontBody = findObjectBody(raw, fontObjectIds[key]!) ?? "";
    const toUnicodeRef = /\/ToUnicode (\d+) 0 R/.exec(fontBody);
    assert.ok(toUnicodeRef, `ToUnicode ausente para ${key}`);
    const cmapStream = findObjectStream(raw, Number(toUnicodeRef[1]));
    assert.ok(cmapStream, `stream ToUnicode ausente para ${key}`);
    cmaps[key] = parseToUnicodeCmap(cmapStream);
  }
  const lines: string[] = [];
  const streamRe = /stream\n([\s\S]*?)\nendstream/g;
  let stream: RegExpExecArray | null;
  while ((stream = streamRe.exec(raw)) !== null) {
    const content = stream[1] ?? "";
    if (!content.includes("BT /F1") && !content.includes("BT /F2")) continue;
    const opRe = /\bBT \/F([12])[^\n]*?<([0-9A-Fa-f]+)> Tj ET/g;
    let op: RegExpExecArray | null;
    while ((op = opRe.exec(content)) !== null) {
      const key = `F${op[1]}`;
      const hex = op[2] ?? "";
      let decoded = "";
      for (let i = 0; i + 4 <= hex.length; i += 4) {
        const gid = Number.parseInt(hex.slice(i, i + 4), 16);
        decoded += cmaps[key]?.get(gid) ?? "?";
      }
      lines.push(decoded);
    }
  }
  return lines.join("\n");
}

function buildSyntheticModel(): ExportWorkbookModel {
  const rows: ExportWorkbookModel["sheets"][number]["rows"] = [];
  for (let i = 1; i <= 130; i += 1) {
    rows.push([
      `LINHA ${String(i).padStart(3, "0")} — Ação de manutenção / ção`,
      i % 3 === 0 ? null : `1234.${String(i % 100).padStart(2, "0")}`,
      i,
      null,
      `Texto longo com acentuação: coração, atenção, aviação, çedilha, já, não, também — e mais um pouco de descrição para forçar a quebra de linha dentro da célula ${i}.`,
    ]);
  }
  return {
    filename: "sintetico.xlsx",
    title: "PlanilhaGov · Relatório Sintético — Ação",
    disclaimer: "AMBIENTE DEMONSTRATIVO · Valores e parâmetros não homologados. Atenção ao uso.",
    engineVersion: "0.1.0-test",
    parameterSnapshotId: "snap-1",
    sheets: [
      {
        name: "Resumo Geral",
        columns: ["Campo", "Valor"],
        columnWidths: [34, 72],
        rows: [
          ["Data de referência", "2026-12-31"],
          ["Símbolo fora do WinAnsi", "valor 😀 fim"],
          ["Transliteração", "a−b·c…d\te"],
          ["Número decimal", "1234.56"],
          ["Número inteiro", 2540],
          ["Booleano", true],
          ["Vazio", null],
        ],
      },
      {
        name: "Tabela Longa",
        columns: ["Descrição", "Valor (R$)", "Quantidade", "Nulo", "Observação"],
        columnWidths: [28, 20, 12, 10, 60],
        rows,
      },
    ],
  };
}

test("gera PDF A4 com header, xref, trailer, fonte TTF embutida e múltiplas páginas", () => {
  const model = buildSyntheticModel();
  const pdf = buildReportPdf(model);
  const buffer = Buffer.from(pdf);
  const text = buffer.toString("latin1");
  const extracted = extractPdfText(buffer);

  assert.ok(text.startsWith("%PDF-1.7"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.match(text, /\/Type \/Catalog/);
  assert.match(text, /\/Type \/Pages/);
  assert.match(text, /\/Lang \(pt-BR\)/);
  assert.match(text, /\/BaseFont \/DejaVuSans\b/);
  assert.match(text, /\/BaseFont \/DejaVuSans-Bold\b/);
  assert.match(text, /\/Encoding \/Identity-H/);
  assert.match(text, /\/Subtype \/CIDFontType2/);
  assert.match(text, /\/FontFile2 \d+ 0 R/);
  assert.match(text, /\/ToUnicode \d+ 0 R/);
  assert.match(text, /\/CIDToGIDMap \/Identity/);
  assert.match(text, /\/MediaBox \[0 0 595\.28 841\.89\]/);
  assert.match(text, /\/Producer \(PlanilhaGov engine\)/);
  assert.match(text, /\/CreationDate \(D:\d{14}\+00'00'\)/);
  assert.match(text, /\/ModDate \(D:\d{14}\+00'00'\)/);
  assert.match(text, /\/Title <FEFF[0-9A-F]+>/);
  assert.ok(text.includes(Buffer.from("PlanilhaGov", "utf8").toString("latin1")));

  // metadados XMP e OutputIntent sRGB
  assert.match(text, /\/Type \/Metadata \/Subtype \/XML/);
  assert.match(text, /<dc:title>/);
  assert.match(text, /<dc:creator>/);
  assert.match(text, /<xmp:CreateDate>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z<\/xmp:CreateDate>/);
  assert.match(text, /<pdf:Producer>PlanilhaGov engine<\/pdf:Producer>/);
  assert.match(text, /\/Type \/OutputIntent/);
  assert.match(text, /\/S \/GTS_PDFA1/);
  assert.match(text, /\/OutputConditionIdentifier \(sRGB IEC61966-2\.1\)/);
  assert.match(text, /\/DestOutputProfile \d+ 0 R/);

  // sem criptografia / transparência
  assert.ok(!text.includes("/Encrypt"));
  assert.ok(!text.includes("/SMask"));
  assert.ok(!text.includes("/CA "));

  // xref e offsets
  const startxrefMatch = text.match(/startxref\n(\d+)\n%%EOF\s*$/);
  assert.ok(startxrefMatch, "startxref ausente");
  const xrefOffset = Number(startxrefMatch[1]);
  assert.ok(text.slice(xrefOffset, xrefOffset + 4) === "xref");
  const xrefHeaderMatch = text.slice(xrefOffset).match(/^xref\n0 (\d+)\n/);
  assert.ok(xrefHeaderMatch, "cabeçalho xref ausente");
  const totalObjects = Number(xrefHeaderMatch[1]);
  const entriesStart = xrefOffset + `xref\n0 ${totalObjects}\n`.length;
  for (let id = 1; id < totalObjects; id += 1) {
    const entry = text.slice(entriesStart + id * 20, entriesStart + (id + 1) * 20);
    assert.match(entry, /^\d{10} 00000 n \n$/);
    const offset = Number(entry.slice(0, 10));
    assert.ok(text.startsWith(`${id} 0 obj`, offset), `offset inválido para objeto ${id}`);
  }
  const trailerMatch = text.match(/trailer\n<< \/Size (\d+) \/Root 1 0 R \/Info (\d+) 0 R \/ID \[<([0-9A-F]{32})> <([0-9A-F]{32})>\] >>/);
  assert.ok(trailerMatch);
  assert.equal(Number(trailerMatch[1]), totalObjects);
  assert.equal(trailerMatch[3], trailerMatch[4]);

  // contagem de páginas
  const countMatch = text.match(/\/Type \/Pages \/Kids \[[^\]]+\] \/Count (\d+)/);
  assert.ok(countMatch, "/Count ausente");
  const reportedCount = Number(countMatch[1]);
  const pageObjects = text.match(/\/Type \/Page\b/g) ?? [];
  assert.equal(pageObjects.length, reportedCount);
  assert.ok(reportedCount >= 2, `esperava múltiplas páginas, obteve ${reportedCount}`);

  // conteúdo esperado (extraído via ToUnicode)
  assert.ok(extracted.includes("PlanilhaGov - Relatório Sintético — Ação"));
  assert.ok(extracted.includes("Tabela Longa"));
  assert.ok(extracted.includes("Ação de"));
  assert.ok(extracted.includes("manutenção"));
  assert.ok(extracted.includes("coração"));
  assert.ok(extracted.includes("Página 1 de"));
  assert.ok(extracted.includes(`Página ${reportedCount} de ${reportedCount}`));
  assert.ok(extracted.includes("Ano de referência: 2026"));
  assert.ok(extracted.includes("engineVersion: 0.1.0-test"));
  assert.ok(extracted.includes("1.234,56"));
  assert.ok(extracted.includes("2.540"));
  assert.ok(extracted.includes("a-b-c...d e"));
  assert.ok(extracted.includes("valor ? fim"));
  assert.ok(extracted.includes("Sim"));

  // nunca exibir lixo
  assert.ok(!extracted.includes("undefined"));
  assert.ok(!extracted.includes("NaN"));
  assert.ok(!extracted.includes("[object Object]"));
});

test("embute as duas fontes TTF com FontFile2 e ToUnicode CMap", () => {
  const pdf = buildReportPdf(buildSyntheticModel());
  const text = Buffer.from(pdf).toString("latin1");
  const fontFiles = text.match(/\/FontFile2 \d+ 0 R/g) ?? [];
  assert.equal(fontFiles.length, 2);
  const toUnicode = text.match(/\/ToUnicode \d+ 0 R/g) ?? [];
  assert.equal(toUnicode.length, 2);
  const cmaps = text.match(/beginbfchar[\s\S]*?endbfchar/g) ?? [];
  assert.ok(cmaps.length >= 2, "ToUnicode CMap ausente");
  // acentos PT-BR preservados na extração
  const extracted = extractPdfText(Buffer.from(pdf));
  for (const sample of ["Ação", "manutenção", "coração", "atenção", "aviação", "çedilha", "já", "não", "também", "Página", "Observação"]) {
    assert.ok(extracted.includes(sample), `texto extraído deveria conter ${sample}`);
  }
});

test("quebra páginas longas repetindo o cabeçalho de coluna", () => {
  const model = buildSyntheticModel();
  const pdf = buildReportPdf(model);
  const extracted = extractPdfText(Buffer.from(pdf));
  const occurrences = extracted.split("Observação").length - 1;
  assert.ok(occurrences >= 2, `cabeçalho de coluna deveria repetir por página (${occurrences})`);
});

test("converte texto para WinAnsi com transliteração e fallback", () => {
  assert.equal(toWinAnsiText("çãéÇÃÉ"), "çãéÇÃÉ");
  assert.equal(toWinAnsiText("−"), "-");
  assert.equal(toWinAnsiText("·"), "-");
  assert.equal(toWinAnsiText("…"), "...");
  assert.equal(toWinAnsiText("\t"), " ");
  assert.equal(toWinAnsiText("😀"), "?");
  assert.equal(toWinAnsiText("—").charCodeAt(0), 0x97);
  assert.equal(toWinAnsiText("’").charCodeAt(0), 0x92);
});

test("formata números em pt-BR e nunca exibe undefined/NaN", () => {
  assert.equal(formatPtBrNumeric("1234.56"), "1.234,56");
  assert.equal(formatPtBrNumeric("-1234567.5"), "-1.234.567,5");
  assert.equal(formatCell(1234567), "1.234.567");
  assert.equal(formatCell(1234.5), "1.234,5");
  assert.equal(formatCell("1234.50"), "1.234,50");
  assert.equal(formatCell("2026-01-01"), "2026-01-01");
  assert.equal(formatCell(null), "");
  assert.equal(formatCell(undefined), "");
  assert.equal(formatCell(Number.NaN), "");
  assert.equal(formatCell("undefined"), "");
  assert.equal(formatCell("NaN"), "");
  assert.equal(formatCell(true), "Sim");
});

test("gera PDF a partir do workbook real do regime DEMO", async () => {
  const { createDemoInput } = await import("../src/app/demo-input");
  const { calculate } = await import("../src/engine/index");
  const { buildExportWorkbookModel } = await import("../src/server/export-model");
  const input = createDemoInput();
  const model = buildExportWorkbookModel(input, calculate(input));
  const pdf = buildReportPdf(model);
  const buffer = Buffer.from(pdf);
  const text = buffer.toString("latin1");
  const extracted = extractPdfText(buffer);
  assert.ok(text.startsWith("%PDF-1.7"));
  assert.ok(extracted.includes("PlanilhaGov - Formação de preços"));
  assert.ok(extracted.includes("Resumo Geral"));
  assert.ok(extracted.includes("Memória por posto"));
  assert.ok(extracted.includes("Página 1 de"));
  assert.ok(!extracted.includes("undefined"));
  assert.ok(!extracted.includes("NaN"));
  assert.ok(!extracted.includes("[object Object]"));
});

// Garante que o texto Unicode é extraível de volta pelos helpers via ToUnicode.
test("texto com acentos PT-BR é extraído de volta pelo ToUnicode", () => {
  const model: ExportWorkbookModel = {
    filename: "t.xlsx",
    title: "Ação çãé",
    disclaimer: "Aviso — atenção",
    engineVersion: "1.0",
    parameterSnapshotId: "s",
    sheets: [{ name: "Aba", columns: ["Coluna"], columnWidths: [10], rows: [["çãé"]] }],
  };
  const pdf = buildReportPdf(model);
  const decoded = extractPdfText(Buffer.from(pdf));
  assert.ok(decoded.includes("Ação çãé"));
  assert.ok(decoded.includes("Aviso — atenção"));
});

test("rota /api/export/pdf devolve o relatório PDF do mesmo cálculo da planilha", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const base = createDemoInput();
    const request = new Request("https://repactuagov.test/api/export/pdf", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({
        servicePlan: {
          referenceDate: "2026-01-01", taxProfile: base.taxProfile, contract: base.contract, parameters: base.parameters,
          items: [{ id: "sd-1", code: "HT-01", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "120.00" }],
        },
      }),
    });
    const response = await exportPlan(request);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/pdf");
    assert.match(response.headers.get("content-disposition") ?? "", /\.pdf"?$/);
    const buffer = Buffer.from(new Uint8Array(await response.arrayBuffer()));
    const text = buffer.toString("latin1");
    const extracted = extractPdfText(buffer);
    assert.ok(text.startsWith("%PDF-1.7"));
    assert.ok(text.trimEnd().endsWith("%%EOF"));
    assert.match(extracted, /Itens de Serviço/);
    assert.match(extracted, /Página 1 de/);
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});
