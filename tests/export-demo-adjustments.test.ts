import assert from "node:assert/strict";
import test from "node:test";
import { inflateRawSync } from "node:zlib";
import { createDemoInput } from "../src/app/demo-input";
import { createTaxProfileDrafts } from "../src/app/tax-profiles";
import { isPlanSnapshot } from "../src/app/plan-snapshot";
import { CCT_CANDIDATES } from "../src/app/cct-library-panel";
import { calculate, Decimal } from "../src/engine/index";
import { POST as exportXlsx } from "../src/app/api/export/xlsx/route";
import { POST as exportPdf } from "../src/app/api/export/pdf/route";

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

function createDemoSnapshot() {
  const input = createDemoInput();
  input.referenceDate = "2026-01-01";
  input.posts[0]!.salaryBase = "2200.00";
  input.posts[0]!.inputs = [
    { id: "in-demo-1", category: "MATERIAIS", label: "Insumos de limpeza", unit: "UN", quantity: "4", unitValue: "50.00" },
  ];
  const result = calculate(input);
  assert.notEqual(result.status, "INVALID");
  return {
    snapshot: {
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
    },
    result,
  };
}

test("rota XLSX do DEMO inclui abas Reajuste e Reequilíbrio e cabeçalho do órgão no Resumo Geral", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const { snapshot, result } = createDemoSnapshot();
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({
        snapshot,
        adjustments: {
          orgHeader: {
            organizationName: "Universidade Federal de Exemplo",
            uasg: "153999",
          },
          readjustment: {
            indexName: "IPCA",
            indexRate: "0.045",
            baseDate: "2026-01-01",
            applicationDate: "2027-01-01",
            retroactiveMonths: 2,
          },
          reequilibrium: {
            cause: "FATO_DO_PRINCIPE",
            justification: "Aumento extraordinário documentado de insumos químicos.",
            retroactiveMonths: 1,
            variations: { inputs: "0.12" },
          },
        },
      }),
    });

    const response = await exportXlsx(request);
    assert.equal(response.status, 200);
    const files = unzipLocalEntries(new Uint8Array(await response.arrayBuffer()));
    const workbook = files.get("xl/workbook.xml") ?? "";
    const sheetNames = [...workbook.matchAll(/<sheet name="([^"]+)"/g)].map((match) => match[1]);

    assert.ok(sheetNames.includes("Resumo Geral"));
    assert.ok(sheetNames.includes("Reajuste"));
    assert.ok(sheetNames.includes("Reequilíbrio"));

    const summaryXml = files.get(`xl/worksheets/sheet${sheetNames.indexOf("Resumo Geral") + 1}.xml`) ?? "";
    assert.ok(summaryXml.includes("Universidade Federal de Exemplo"));
    assert.ok(summaryXml.includes("153999"));
    const expectedGlobal = new Decimal(result.contracts[0]!.totalMonthly).times(snapshot.input.contract.durationMonths).toFixed(2);
    assert.ok(summaryXml.includes(`<f>B16*B11</f><v>${expectedGlobal}</v></c>`));

    const readjustmentXml = files.get(`xl/worksheets/sheet${sheetNames.indexOf("Reajuste") + 1}.xml`) ?? "";
    assert.ok(readjustmentXml.includes("IPCA"));
    assert.ok(readjustmentXml.includes("<f>B10-B9</f>"));
    assert.ok(readjustmentXml.includes("<f>ROUND(B11*B8,2)</f>"));
    assert.ok(readjustmentXml.includes("<f>D16-C16</f>"));

    const reequilibriumXml = files.get(`xl/worksheets/sheet${sheetNames.indexOf("Reequilíbrio") + 1}.xml`) ?? "";
    assert.ok(reequilibriumXml.includes("FATO_DO_PRINCIPE"));
    assert.ok(reequilibriumXml.includes("Aumento extraordinário documentado de insumos químicos."));
    assert.ok(reequilibriumXml.includes("<f>B9-B8</f>"));
    assert.ok(reequilibriumXml.includes("<f>D14-C14</f>"));
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("rota PDF do DEMO exibe Órgão/UASG no cabeçalho e renderiza seções Reajuste e Reequilíbrio", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const { snapshot } = createDemoSnapshot();
    const request = new Request("https://repactuagov.test/api/export/pdf", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({
        snapshot,
        adjustments: {
          orgHeader: {
            organizationName: "Tribunal Regional de Exemplo",
            uasg: "090123",
          },
          readjustment: {
            indexName: "IPCA",
            indexRate: "0.05",
            baseDate: "2026-01-01",
            applicationDate: "2027-02-01",
            retroactiveMonths: 1,
          },
          reequilibrium: {
            cause: "FATO_IMPREVISIVEL",
            justification: "Alta extraordinária comprovada em notas fiscais.",
            retroactiveMonths: 2,
            variations: { inputs: "0.08" },
          },
        },
      }),
    });

    const response = await exportPdf(request);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/pdf");

    const buffer = Buffer.from(new Uint8Array(await response.arrayBuffer()));
    const extracted = extractPdfText(buffer);
    assert.ok(extracted.includes("Tribunal Regional de Exemplo - UASG 090123"));
    assert.ok(extracted.includes("Reajuste"));
    assert.ok(extracted.includes("IPCA"));
    assert.ok(extracted.includes("Reequilíbrio"));
    assert.ok(extracted.includes("FATO_IMPREVISIVEL"));
    assert.ok(!extracted.includes("undefined"));
    assert.ok(!extracted.includes("[object Object]"));
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("rota DEMO recusa reajuste com interregno inferior a 12 meses com erro amigável 400", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const { snapshot } = createDemoSnapshot();
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({
        snapshot,
        adjustments: {
          readjustment: {
            indexName: "IPCA",
            indexRate: "0.05",
            baseDate: "2026-01-01",
            applicationDate: "2026-10-01",
          },
        },
      }),
    });

    const response = await exportXlsx(request);
    assert.equal(response.status, 400);
    const payload = (await response.json()) as { error?: string };
    assert.match(payload.error ?? "", /12 meses/);
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("rota DEMO valida limites de tamanho para cabeçalho do órgão", async () => {
  const previousUrl = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "https://repactuagov.test";
  try {
    const { snapshot } = createDemoSnapshot();
    const request = new Request("https://repactuagov.test/api/export/xlsx", {
      method: "POST",
      headers: { origin: "https://repactuagov.test", "content-type": "application/json" },
      body: JSON.stringify({
        snapshot,
        adjustments: {
          orgHeader: {
            organizationName: "A".repeat(201),
            uasg: "153999",
          },
        },
      }),
    });

    const response = await exportXlsx(request);
    assert.equal(response.status, 400);
  } finally {
    if (previousUrl === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousUrl;
  }
});

test("snapshot mantém compatibilidade retroativa com campos opcionais de triagem de cláusulas CCT", () => {
  const { snapshot } = createDemoSnapshot();
  const withTriage = {
    ...snapshot,
    cctRecords: [
      {
        ...CCT_CANDIDATES[0]!,
        floorSalary: "1850.00",
        foodAllowance: "520.00",
        clauses: [
          {
            id: "cl-1",
            title: "Cláusula 10ª — Piso salarial",
            classification: "OBRIGATORIA_TRABALHISTA" as const,
          },
          {
            id: "cl-2",
            title: "Cláusula 42ª — Participação nos lucros",
            classification: "VEDADA_NAO_VINCULANTE" as const,
            justification: "Art. 135, § 1º, Lei 14.133/2021 — não vincula a Administração.",
          },
        ],
      },
    ],
  };
  assert.equal(isPlanSnapshot(withTriage), true);
});
