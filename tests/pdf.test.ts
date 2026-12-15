import assert from "node:assert/strict";
import test from "node:test";
import { buildReportPdf, formatCell, formatPtBrNumeric, toWinAnsiText } from "../src/server/pdf-report";
import type { ExportWorkbookModel } from "../src/server/export-model";
import { POST as exportPlan } from "../src/app/api/export/xlsx/route";
import { createDemoInput } from "../src/app/demo-input";

const WINANSI_REVERSE: Record<number, string> = {
  0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡",
  0x88: "ˆ", 0x89: "‰", 0x8a: "Š", 0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž",
  0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—",
  0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ",
};

function decodeWinAnsi(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes).toString("latin1");
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    const mapped = WINANSI_REVERSE[code];
    out += mapped ?? raw[i];
  }
  return out;
}

function decodeBufferWinAnsi(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    const mapped = WINANSI_REVERSE[code];
    out += mapped ?? raw[i];
  }
  return out;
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

test("gera PDF A4 com header, xref, trailer, WinAnsi e múltiplas páginas", () => {
  const model = buildSyntheticModel();
  const pdf = buildReportPdf(model);
  const buffer = Buffer.from(pdf);
  const text = decodeBufferWinAnsi(buffer);

  assert.ok(text.startsWith("%PDF-1."));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.match(text, /\/Type \/Catalog/);
  assert.match(text, /\/Type \/Pages/);
  assert.match(text, /\/BaseFont \/Helvetica\b/);
  assert.match(text, /\/BaseFont \/Helvetica-Bold\b/);
  assert.match(text, /\/Encoding \/WinAnsiEncoding/);
  assert.match(text, /\/MediaBox \[0 0 595\.28 841\.89\]/);
  assert.match(text, /\/Title \(.*PlanilhaGov/);
  assert.match(text, /\/Author \(PlanilhaGov\)/);
  assert.match(text, /\/Producer \(PlanilhaGov engine\)/);
  assert.match(text, /\/CreationDate \(D:\d{14}\+00'00'\)/);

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
  const trailerMatch = text.match(/trailer\n<< \/Size (\d+) \/Root 1 0 R \/Info 5 0 R >>/);
  assert.ok(trailerMatch);
  assert.equal(Number(trailerMatch[1]), totalObjects);

  // contagem de páginas
  const countMatch = text.match(/\/Type \/Pages \/Kids \[[^\]]+\] \/Count (\d+)/);
  assert.ok(countMatch, "/Count ausente");
  const reportedCount = Number(countMatch[1]);
  const pageObjects = text.match(/\/Type \/Page\b/g) ?? [];
  assert.equal(pageObjects.length, reportedCount);
  assert.ok(reportedCount >= 2, `esperava múltiplas páginas, obteve ${reportedCount}`);

  // conteúdo esperado (decodificando WinAnsi)
  assert.ok(text.includes("PlanilhaGov - Relatório Sintético — Ação"));
  assert.ok(text.includes("Tabela Longa"));
  assert.ok(text.includes("Ação de"));
  assert.ok(text.includes("manutenção"));
  assert.ok(text.includes("coração"));
  assert.ok(text.includes("Página 1 de"));
  assert.ok(text.includes(`Página ${reportedCount} de ${reportedCount}`));
  assert.ok(text.includes("Ano de referência: 2026"));
  assert.ok(text.includes("engineVersion: 0.1.0-test"));
  assert.ok(text.includes("1.234,56"));
  assert.ok(text.includes("2.540"));
  assert.ok(text.includes("a-b-c...d e"));
  assert.ok(text.includes("valor ? fim"));
  assert.ok(text.includes("Sim"));

  // nunca exibir lixo
  assert.ok(!text.includes("undefined"));
  assert.ok(!text.includes("NaN"));
  assert.ok(!text.includes("[object Object]"));
});

test("quebra páginas longas repetindo o cabeçalho de coluna", () => {
  const model = buildSyntheticModel();
  const pdf = buildReportPdf(model);
  const text = decodeBufferWinAnsi(Buffer.from(pdf));
  const occurrences = text.split("Observação").length - 1;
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
  const text = decodeBufferWinAnsi(Buffer.from(pdf));
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.includes("PlanilhaGov - Formação de preços"));
  assert.ok(text.includes("Resumo Geral"));
  assert.ok(text.includes("Memória por posto"));
  assert.ok(text.includes("Página 1 de"));
  assert.ok(!text.includes("undefined"));
  assert.ok(!text.includes("NaN"));
  assert.ok(!text.includes("[object Object]"));
});

// Garante que decodeWinAnsi também funciona sobre os bytes crus do arquivo.
test("bytes WinAnsi são decodificáveis de volta pelos helpers", () => {
  const model: ExportWorkbookModel = {
    filename: "t.xlsx",
    title: "Ação çãé",
    disclaimer: "Aviso — atenção",
    engineVersion: "1.0",
    parameterSnapshotId: "s",
    sheets: [{ name: "Aba", columns: ["Coluna"], columnWidths: [10], rows: [["çãé"]] }],
  };
  const pdf = buildReportPdf(model);
  const decoded = decodeWinAnsi(pdf);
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
    assert.match(response.headers.get("content-disposition") ?? "", /\.pdf"$/);
    const text = Buffer.from(new Uint8Array(await response.arrayBuffer())).toString("latin1");
    assert.ok(text.startsWith("%PDF-1."));
    assert.ok(text.trimEnd().endsWith("%%EOF"));
    assert.match(text, /Itens de Serviço/);
    assert.match(text, /Página 1 de/);
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});
