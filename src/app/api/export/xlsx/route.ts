import { calculate, calculateLinkedAccount, calculateReadjustment, calculateRepactuation, calculateSemDemo, projectRenewal, simulateTaxTransition } from "../../../../../dist/src/engine/index.js";
import type { ReadjustmentOptions, RepactuationOptions, RenewalOptions, SemDemoCalculationInput, TaxTransitionOptions } from "@/engine/types";
import { isPlanSnapshot } from "@/app/plan-snapshot";
import { buildExportWorkbookModel, buildSemDemoExportWorkbookModel } from "@/server/export-model";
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isNonNegativeDecimal(value: unknown): value is string | number {
  if (typeof value !== "string" && typeof value !== "number") return false;
  if (typeof value === "number") return Number.isFinite(value) && value >= 0;
  return /^\d+(?:\.\d+)?$/.test(value);
}

function readRepactuationOptions(value: unknown): RepactuationOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !Number.isSafeInteger(value.retroactiveMonths) || Number(value.retroactiveMonths) < 0) {
    throw new RequestProblem("As opções de repactuação são inválidas.", 400);
  }
  const decimalMap = (candidate: unknown): candidate is Record<string, string | number> =>
    candidate === undefined || (isRecord(candidate) && Object.values(candidate).every(isNonNegativeDecimal));
  if (!decimalMap(value.newSalaryBaseByPost) || !decimalMap(value.inputIndexByPost)
    || (value.inputIndex !== undefined && !isNonNegativeDecimal(value.inputIndex))) {
    throw new RequestProblem("Os índices ou salários da repactuação são inválidos.", 400);
  }
  if (value.newBenefitsByPost !== undefined) {
    if (!isRecord(value.newBenefitsByPost) || !Object.values(value.newBenefitsByPost).every((entry) =>
      isRecord(entry) && Object.values(entry).every(isNonNegativeDecimal))) {
      throw new RequestProblem("Os benefícios da repactuação são inválidos.", 400);
    }
  }
  return value as unknown as RepactuationOptions;
}

function readRenewalOptions(value: unknown): RenewalOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)
    || (value.year !== undefined && (!Number.isSafeInteger(value.year) || Number(value.year) < 2))
    || (value.residualIndemnifiedNoticeFactor !== undefined && (!isNonNegativeDecimal(value.residualIndemnifiedNoticeFactor) || Number(value.residualIndemnifiedNoticeFactor) > 1))
    || ["zeroWorkedNotice", "zeroWorkedNoticeReflexes", "zeroAmortizableInputs"].some((key) => value[key] !== undefined && typeof value[key] !== "boolean")
    || (value.amortizableInputCategories !== undefined && (!Array.isArray(value.amortizableInputCategories) || !value.amortizableInputCategories.every((item) => typeof item === "string" && item.length <= 80)))) {
    throw new RequestProblem("As opções de renovação são inválidas.", 400);
  }
  return value as unknown as RenewalOptions;
}

function readReadjustmentOptions(value: unknown): ReadjustmentOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) throw new RequestProblem("As opções de reajuste são inválidas.", 400);
  const rate = value.indexRate;
  const validRate = (candidate: unknown): boolean => {
    if (typeof candidate === "number") return Number.isFinite(candidate) && candidate > -1;
    return typeof candidate === "string" && /^-?\d+(?:\.\d+)?$/.test(candidate) && Number(candidate) > -1;
  };
  if (!validRate(rate)
    || (value.retroactiveMonths !== undefined && (!Number.isSafeInteger(value.retroactiveMonths) || Number(value.retroactiveMonths) < 0))
    || (value.base !== undefined && value.base !== "CONTRACT_TOTAL")) {
    throw new RequestProblem("Confira o índice, a base e os meses retroativos do reajuste.", 400);
  }
  return value as unknown as ReadjustmentOptions;
}

function readSemDemoInput(value: unknown): SemDemoCalculationInput {
  if (!isRecord(value) || value.regime !== "SEM_DEMO"
    || typeof value.calculationId !== "string" || value.calculationId.length > 120
    || typeof value.referenceDate !== "string" || value.referenceDate.length > 20
    || !Number.isSafeInteger(value.durationMonths)
    || !Array.isArray(value.items)) {
    throw new RequestProblem("Envie os dados válidos para a composição SEM_DEMO.", 400);
  }
  if (value.items.length > MAX_ITEMS) throw new RequestProblem("A composição SEM_DEMO excede o limite de 1.000 itens.", 413);
  const items = value.items.map((candidate, index) => {
    if (!isRecord(candidate) || typeof candidate.id !== "string" || candidate.id.length > 120
      || typeof candidate.description !== "string" || candidate.description.length > 500
      || typeof candidate.unit !== "string" || candidate.unit.length > 80
      || (typeof candidate.monthlyQuantity !== "number" && typeof candidate.monthlyQuantity !== "string")
      || (typeof candidate.unitPrice !== "number" && typeof candidate.unitPrice !== "string")
      || (typeof candidate.monthlyQuantity === "string" && candidate.monthlyQuantity.length > 80)
      || (typeof candidate.unitPrice === "string" && candidate.unitPrice.length > 80)
      || (candidate.priceSource !== undefined && (typeof candidate.priceSource !== "string" || candidate.priceSource.length > 500))) {
      throw new RequestProblem(`O item ${index + 1} da composição SEM_DEMO é inválido.`, 400);
    }
    return candidate as unknown as SemDemoCalculationInput["items"][number];
  });
  return {
    regime: "SEM_DEMO",
    calculationId: value.calculationId,
    referenceDate: value.referenceDate,
    durationMonths: value.durationMonths as number,
    items,
  };
}

function readTaxTransitionOptions(value: unknown): TaxTransitionOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) throw new RequestProblem("As opções da revisão tributária são inválidas.", 400);
  const validRate = (candidate: unknown) => isNonNegativeDecimal(candidate) && Number(candidate) <= 1;
  const regimes = ["LUCRO_PRESUMIDO", "LUCRO_REAL", "SIMPLES_ANEXO_IV", "DESONERADO_CPRB"];
  if ((value.targetRate !== undefined && !validRate(value.targetRate))
    || (value.creditableInputShare !== undefined && !validRate(value.creditableInputShare))
    || (value.effectiveCreditRate !== undefined && !validRate(value.effectiveCreditRate))
    || (value.hybridRetainedTaxRate !== undefined && !validRate(value.hybridRetainedTaxRate))
    || (value.includeInIssBase !== undefined && typeof value.includeInIssBase !== "boolean")
    || (value.hybridRegime !== undefined && typeof value.hybridRegime !== "boolean")
    || (value.enabled !== undefined && typeof value.enabled !== "boolean")
    || (value.currentRegime !== undefined && !regimes.includes(String(value.currentRegime)))
    || (value.enabled !== undefined && value.enabled !== true)) {
    throw new RequestProblem("Confira a alíquota, os créditos e o regime informados para a revisão tributária.", 400);
  }
  return value as unknown as TaxTransitionOptions;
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
      if (isRecord(body) && "semDemo" in body && !("snapshot" in body)) {
        const semDemoInput = readSemDemoInput(body.semDemo);
        const semDemoResult = calculateSemDemo(semDemoInput);
        if (semDemoResult.status === "INVALID") {
          return Response.json({ error: "Corrija os dados da composição SEM_DEMO.", validationErrors: semDemoResult.validationErrors }, { status: 422 });
        }
        const model = buildSemDemoExportWorkbookModel(semDemoInput, semDemoResult);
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
      }
      throw new RequestProblem("Envie um snapshot de planilha válido.", 400);
    }
    const snapshot = asSnapshot(body.snapshot);
    if (!snapshot) throw new RequestProblem("Os dados da planilha estão incompletos ou em formato incompatível.", 400);
    if (tooLargeShape(snapshot)) throw new RequestProblem("A planilha excede os limites de exportação (100 postos, 500 parâmetros, 1.000 insumos e 500 referências CCT).", 413);

    const result = calculate(snapshot.input);
    if (result.status === "INVALID") {
      return Response.json({ error: "Corrija os dados inválidos antes de exportar.", validationErrors: result.validationErrors }, { status: 422 });
    }
    const bodyRecord = body as Record<string, unknown>;
    const adjustments = isRecord(bodyRecord.adjustments) ? bodyRecord.adjustments : {};
    const renewalOptions = readRenewalOptions(adjustments.renewal);
    const renewal = projectRenewal(snapshot.input, renewalOptions ?? { year: 2 }, result);
    const linkedAccount = calculateLinkedAccount(snapshot.input, result);
    const repactuationOptions = readRepactuationOptions(adjustments.repactuation);
    const readjustmentOptions = readReadjustmentOptions(adjustments.readjustment);
    const taxTransitionOptions = readTaxTransitionOptions(adjustments.taxTransition);
    if (taxTransitionOptions?.currentRegime && taxTransitionOptions.currentRegime !== snapshot.input.taxProfile.type) {
      throw new RequestProblem("O regime da revisão tributária deve corresponder ao perfil atual da planilha.", 400);
    }
    const repactuation = repactuationOptions
      ? calculateRepactuation(snapshot.input, repactuationOptions, result)
      : undefined;
    const readjustment = readjustmentOptions
      ? calculateReadjustment(snapshot.input, readjustmentOptions, result)
      : undefined;
    const taxTransition = taxTransitionOptions
      ? simulateTaxTransition(snapshot.input, taxTransitionOptions, result)
      : undefined;
    const model = buildExportWorkbookModel(snapshot.input, result, {
      renewal,
      linkedAccount,
      ...(repactuation ? { repactuation } : {}),
      ...(readjustment ? { readjustment } : {}),
      ...(taxTransition ? { taxTransition } : {}),
    });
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
