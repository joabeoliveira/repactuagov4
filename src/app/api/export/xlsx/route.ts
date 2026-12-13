import { calculate } from "../../../../../dist/src/engine/index.js";
import { isPlanSnapshot } from "@/app/plan-snapshot";
import { buildExportWorkbookModel } from "@/server/export-model";
import { serializeXlsx } from "@/server/ooxml-xlsx";
import { hasTrustedOrigin } from "@/server/plan-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 512 * 1024;
const MAX_POSTS = 100;
const MAX_PARAMETERS = 500;
const MAX_ITEMS = 1_000;

function tooLargeShape(snapshot: ReturnType<typeof asSnapshot>): boolean {
  if (!snapshot) return true;
  let inputCount = snapshot.input.globalInputs.length;
  for (const post of snapshot.input.posts) inputCount += post.inputs?.length ?? 0;
  return snapshot.input.posts.length > MAX_POSTS || snapshot.input.parameters.length > MAX_PARAMETERS ||
    inputCount > MAX_ITEMS || snapshot.cctRecords.length > 500;
}

function asSnapshot(value: unknown) {
  return isPlanSnapshot(value) ? value : null;
}

async function readJson(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) throw new RequestProblem("A planilha excede o limite de 512 KB.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new RequestProblem("Envie os dados da planilha para exportar.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RequestProblem("A planilha excede o limite de 512 KB.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)); }
  catch { throw new RequestProblem("O conteúdo deve usar UTF-8 válido.", 400); }
  try { return JSON.parse(text) as unknown; }
  catch { throw new RequestProblem("Envie um conteúdo JSON válido.", 400); }
}

class RequestProblem extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  try {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body) || !("snapshot" in body)) {
      throw new RequestProblem("Envie um snapshot de planilha válido.", 400);
    }
    const snapshot = asSnapshot(body.snapshot);
    if (!snapshot) throw new RequestProblem("Os dados da planilha estão incompletos ou em formato incompatível.", 400);
    if (tooLargeShape(snapshot)) throw new RequestProblem("A planilha excede os limites de exportação (100 postos, 500 parâmetros, 1.000 insumos e 500 referências CCT).", 413);

    const result = calculate(snapshot.input);
    if (result.status === "INVALID") {
      return Response.json({ error: "Corrija os dados inválidos antes de exportar.", validationErrors: result.validationErrors }, { status: 422 });
    }
    const model = buildExportWorkbookModel(snapshot.input, result);
    const bytes = serializeXlsx(model);
    const bodyBytes = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(bodyBytes).set(bytes);
    return new Response(bodyBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${model.filename}"`,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof RequestProblem) return Response.json({ error: error.message }, { status: error.status });
    console.error("Falha ao gerar exportação XLSX:", error instanceof Error ? error.name : "erro desconhecido");
    return Response.json({ error: "Não foi possível gerar a planilha XLSX." }, { status: 500 });
  }
}
