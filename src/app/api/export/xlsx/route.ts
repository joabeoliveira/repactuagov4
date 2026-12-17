import { calculate, calculateLinkedAccount, calculateReadjustment, calculateReequilibrium, calculateRepactuation, calculateServicePlan, calculateServiceReadjustment, calculateServiceReequilibrium, projectRenewal, projectServiceRenewal, simulateTaxTransition } from "../../../../../dist/src/engine/index.js";
import type { ContractInput, LegalParameter, ReadjustmentOptions, ReequilibriumOptions, RepactuationOptions, RenewalOptions, ServiceItemInput, ServicePlanInput, ServiceReadjustmentOptions, ServiceReequilibriumOptions, ServiceRenewalOptions, TaxProfile, TaxTransitionOptions } from "@/engine/types";
import { isPlanSnapshot } from "@/app/plan-snapshot";
import { buildExportWorkbookModel } from "@/server/export-model";
import type { ExportOrgHeader, ExportWorkbookModel } from "@/server/export-model";
import { buildServiceExportWorkbookModel } from "@/server/service-export-model";
import { serializeXlsx } from "@/server/ooxml-xlsx";
import { buildReportPdf } from "@/server/pdf-report";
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

function readOrgHeader(value: unknown): ExportOrgHeader | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) {
    throw new RequestProblem("Os dados do cabeçalho do órgão são inválidos.", 400);
  }
  if ((value.organizationName !== undefined && (typeof value.organizationName !== "string" || value.organizationName.length > 200))
    || (value.uasg !== undefined && (typeof value.uasg !== "string" || value.uasg.length > 40))) {
    throw new RequestProblem("O nome do órgão deve ter até 200 caracteres e a UASG até 40 caracteres.", 400);
  }
  const organizationName = typeof value.organizationName === "string" ? value.organizationName.trim() : "";
  const uasg = typeof value.uasg === "string" ? value.uasg.trim() : "";
  if (!organizationName && !uasg) return undefined;
  return {
    ...(organizationName ? { organizationName } : {}),
    ...(uasg ? { uasg } : {}),
  };
}

function readDemoReadjustmentOptions(value: unknown): ReadjustmentOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)
    || !isNonNegativeDecimal(value.indexRate)
    || typeof value.applicationDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.applicationDate)
    || (value.baseDate !== undefined && (typeof value.baseDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.baseDate)))
    || (value.retroactiveMonths !== undefined && (!Number.isSafeInteger(value.retroactiveMonths) || Number(value.retroactiveMonths) < 0))
    || (value.indexName !== undefined && (typeof value.indexName !== "string" || value.indexName.length > 80))
    || (value.applyToLabor !== undefined && typeof value.applyToLabor !== "boolean")) {
    throw new RequestProblem("As opções de reajuste são inválidas.", 400);
  }
  return value as unknown as ReadjustmentOptions;
}

function readDemoReequilibriumOptions(value: unknown): ReequilibriumOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !isRecord(value.variations)
    || (value.cause !== undefined && (typeof value.cause !== "string" || value.cause.length > 120))
    || (value.justification !== undefined && (typeof value.justification !== "string" || value.justification.length > 2000))
    || (value.retroactiveMonths !== undefined && (!Number.isSafeInteger(value.retroactiveMonths) || Number(value.retroactiveMonths) < 0))) {
    throw new RequestProblem("As opções de reequilíbrio são inválidas.", 400);
  }
  const { labor, benefits, inputs } = value.variations;
  const validVariation = (candidate: unknown) => candidate === undefined || (isSignedDecimal(candidate) && Number(candidate) > -1);
  if (!validVariation(labor) || !validVariation(benefits) || !validVariation(inputs)) {
    throw new RequestProblem("Informe variações de reequilíbrio maiores que −100%.", 400);
  }
  return value as unknown as ReequilibriumOptions;
}

const TAX_PROFILE_TYPES = ["LUCRO_PRESUMIDO", "LUCRO_REAL", "SIMPLES_ANEXO_IV", "DESONERADO_CPRB"];

function readServicePlan(value: unknown): ServicePlanInput {
  if (!isRecord(value)) throw new RequestProblem("Os dados da planilha Sem DEMO são inválidos.", 400);
  const { referenceDate, items, taxProfile, contract, parameters, calculationId } = value;
  if (typeof referenceDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(referenceDate)) {
    throw new RequestProblem("Informe uma data de referência válida para a planilha Sem DEMO.", 400);
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ITEMS) {
    throw new RequestProblem("A planilha Sem DEMO precisa de 1 a 1.000 itens de serviço.", 400);
  }
  const parsedItems: ServiceItemInput[] = items.map((entry, index) => {
    if (!isRecord(entry) || typeof entry.description !== "string" || !entry.description.trim()
      || !isNonNegativeDecimal(entry.monthlyQuantity) || !isNonNegativeDecimal(entry.directUnitCost)) {
      throw new RequestProblem(`Confira descrição, quantidade e custo direto do item ${index + 1}.`, 400);
    }
    return {
      id: typeof entry.id === "string" && entry.id ? entry.id.slice(0, 80) : `sd-item-${index + 1}`,
      code: typeof entry.code === "string" ? entry.code.slice(0, 40) : `SD-${index + 1}`,
      description: entry.description.trim().slice(0, 200),
      unit: typeof entry.unit === "string" && entry.unit ? entry.unit.slice(0, 30) : "UNIDADE",
      monthlyQuantity: String(entry.monthlyQuantity),
      directUnitCost: String(entry.directUnitCost),
    };
  });
  if (!isRecord(taxProfile) || typeof taxProfile.type !== "string" || !TAX_PROFILE_TYPES.includes(taxProfile.type)) {
    throw new RequestProblem("Perfil tributário inválido para a planilha Sem DEMO.", 400);
  }
  if (!isRecord(contract) || typeof contract.municipalityId !== "string" || !isNonNegativeDecimal(contract.issRate)
    || !isNonNegativeDecimal(contract.workingDaysPerMonth)) {
    throw new RequestProblem("Confira os dados do contrato da planilha Sem DEMO.", 400);
  }
  const durationMonths = Number(contract.durationMonths);
  if (!Number.isSafeInteger(durationMonths) || durationMonths < 1 || durationMonths > 360) {
    throw new RequestProblem("O prazo do contrato deve ficar entre 1 e 360 meses.", 400);
  }
  if (!Array.isArray(parameters) || parameters.length > MAX_PARAMETERS) {
    throw new RequestProblem("Informe os parâmetros legais usados na planilha Sem DEMO.", 400);
  }
  return {
    calculationId: typeof calculationId === "string" && calculationId ? calculationId.slice(0, 80) : "sem-demo",
    referenceDate, items: parsedItems,
    taxProfile: taxProfile as unknown as TaxProfile,
    contract: { ...(contract as unknown as ContractInput), durationMonths },
    parameters: parameters as LegalParameter[],
  };
}

function isSignedDecimal(value: unknown): value is string | number {
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value);
}

function readServiceReadjustmentOptions(value: unknown): ServiceReadjustmentOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !isNonNegativeDecimal(value.indexRate)
    || typeof value.applicationDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.applicationDate)
    || (value.baseDate !== undefined && (typeof value.baseDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.baseDate)))
    || (value.retroactiveMonths !== undefined && (!Number.isSafeInteger(value.retroactiveMonths) || Number(value.retroactiveMonths) < 0))
    || (value.indexName !== undefined && typeof value.indexName !== "string")) {
    throw new RequestProblem("As opções de reajuste da planilha Sem DEMO são inválidas.", 400);
  }
  return value as unknown as ServiceReadjustmentOptions;
}

function readServiceReequilibriumOptions(value: unknown): ServiceReequilibriumOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !isSignedDecimal(value.variation) || Number(value.variation) <= -1
    || (value.cause !== undefined && typeof value.cause !== "string")
    || (value.justification !== undefined && (typeof value.justification !== "string" || value.justification.length > 2000))
    || (value.retroactiveMonths !== undefined && (!Number.isSafeInteger(value.retroactiveMonths) || Number(value.retroactiveMonths) < 0))) {
    throw new RequestProblem("As opções de reequilíbrio da planilha Sem DEMO são inválidas.", 400);
  }
  return value as unknown as ServiceReequilibriumOptions;
}

function readServiceRenewalOptions(value: unknown): ServiceRenewalOptions | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)
    || (value.extensionMonths !== undefined && (!Number.isSafeInteger(value.extensionMonths) || Number(value.extensionMonths) < 1 || Number(value.extensionMonths) > 120))
    || (value.indexRate !== undefined && !isNonNegativeDecimal(value.indexRate))
    || (value.indexName !== undefined && typeof value.indexName !== "string")) {
    throw new RequestProblem("As opções de renovação da planilha Sem DEMO são inválidas.", 400);
  }
  return value as unknown as ServiceRenewalOptions;
}

function serviceAdjustmentProblem(code: string): string {
  switch (code) {
    case "READJUSTMENT_INTERVAL_BELOW_12_MONTHS": return "A data de aplicação do reajuste precisa de pelo menos 12 meses contados da data-base.";
    case "READJUSTMENT_APPLICATION_BEFORE_BASE": return "A data de aplicação do reajuste não pode ser anterior à data-base.";
    case "READJUSTMENT_BASE_DATE_INVALID": return "Informe uma data-base válida para o reajuste.";
    case "READJUSTMENT_APPLICATION_DATE_INVALID": return "Informe a data de aplicação do reajuste.";
    case "READJUSTMENT_INDEX_INVALID": return "Confira o índice de reajuste informado.";
    case "REEQUILIBRIUM_VARIATION_INVALID":
    case "REEQUILIBRIUM_LABOR_VARIATION_INVALID":
    case "REEQUILIBRIUM_BENEFITS_VARIATION_INVALID":
    case "REEQUILIBRIUM_INPUTS_VARIATION_INVALID":
      return "Informe uma variação de reequilíbrio maior que −100%.";
    default: return "Não foi possível calcular o reajuste ou o reequilíbrio informado.";
  }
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

type ExportFormat = "xlsx" | "pdf";

function exportResponse(model: ExportWorkbookModel, format: ExportFormat): Response {
  if (format === "pdf") {
    const pdfBytes = buildReportPdf(model);
    const pdfBody = new ArrayBuffer(pdfBytes.byteLength);
    new Uint8Array(pdfBody).set(pdfBytes);
    return new Response(pdfBody, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${model.filename.replace(/\.xlsx$/, ".pdf")}"`,
        "Content-Length": String(pdfBytes.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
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

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  try {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new RequestProblem("Envie um snapshot de planilha válido.", 400);
    }
    const bodyRecord = body as Record<string, unknown>;
    const format: ExportFormat = new URL(request.url).pathname.endsWith("/pdf") ? "pdf" : "xlsx";
    if ("servicePlan" in bodyRecord) {
      const planInput = readServicePlan(bodyRecord.servicePlan);
      const planResult = calculateServicePlan(planInput);
      if (planResult.status === "INVALID") {
        return Response.json({ error: "Corrija os dados inválidos antes de exportar.", validationErrors: planResult.validationErrors }, { status: 422 });
      }
      const serviceAdjustments = isRecord(bodyRecord.serviceAdjustments) ? bodyRecord.serviceAdjustments : {};
      const readjustOptions = readServiceReadjustmentOptions(serviceAdjustments.readjustment);
      const reequilibriumOptions = readServiceReequilibriumOptions(serviceAdjustments.reequilibrium);
      const renewalOptions = readServiceRenewalOptions(serviceAdjustments.renewal);
      let readjustment;
      let reequilibrium;
      let renewal;
      try {
        readjustment = readjustOptions ? calculateServiceReadjustment(planInput, readjustOptions, planResult) : undefined;
        reequilibrium = reequilibriumOptions ? calculateServiceReequilibrium(planInput, reequilibriumOptions, planResult) : undefined;
        renewal = renewalOptions ? projectServiceRenewal(planInput, renewalOptions, planResult) : undefined;
      } catch (error) {
        throw new RequestProblem(serviceAdjustmentProblem(error instanceof Error ? error.message : ""), 400);
      }
      return exportResponse(buildServiceExportWorkbookModel(planInput, planResult, {
        ...(readjustment ? { readjustment } : {}),
        ...(reequilibrium ? { reequilibrium } : {}),
        ...(renewal ? { renewal } : {}),
      }), format);
    }
    if (!("snapshot" in body)) {
      throw new RequestProblem("Envie um snapshot de planilha válido.", 400);
    }
    const snapshot = asSnapshot(body.snapshot);
    if (!snapshot) throw new RequestProblem("Os dados da planilha estão incompletos ou em formato incompatível.", 400);
    if (tooLargeShape(snapshot)) throw new RequestProblem("A planilha excede os limites de exportação (100 postos, 500 parâmetros, 1.000 insumos e 500 referências CCT).", 413);

    const result = calculate(snapshot.input);
    if (result.status === "INVALID") {
      return Response.json({ error: "Corrija os dados inválidos antes de exportar.", validationErrors: result.validationErrors }, { status: 422 });
    }
    const adjustments = isRecord(bodyRecord.adjustments) ? bodyRecord.adjustments : {};
    const renewalOptions = readRenewalOptions(adjustments.renewal);
    const renewal = projectRenewal(snapshot.input, renewalOptions ?? { year: 2 }, result);
    const linkedAccount = calculateLinkedAccount(snapshot.input, result);
    const repactuationOptions = readRepactuationOptions(adjustments.repactuation);
    const readjustmentOptions = readDemoReadjustmentOptions(adjustments.readjustment);
    const reequilibriumOptions = readDemoReequilibriumOptions(adjustments.reequilibrium);
    const orgHeader = readOrgHeader(adjustments.orgHeader ?? bodyRecord.orgHeader);
    const taxTransitionOptions = readTaxTransitionOptions(adjustments.taxTransition);
    if (taxTransitionOptions?.currentRegime && taxTransitionOptions.currentRegime !== snapshot.input.taxProfile.type) {
      throw new RequestProblem("O regime da revisão tributária deve corresponder ao perfil atual da planilha.", 400);
    }
    const repactuation = repactuationOptions
      ? calculateRepactuation(snapshot.input, repactuationOptions, result)
      : undefined;
    let readjustment;
    let reequilibrium;
    try {
      readjustment = readjustmentOptions
        ? calculateReadjustment(snapshot.input, readjustmentOptions, result)
        : undefined;
      reequilibrium = reequilibriumOptions
        ? calculateReequilibrium(snapshot.input, reequilibriumOptions, result)
        : undefined;
    } catch (error) {
      throw new RequestProblem(serviceAdjustmentProblem(error instanceof Error ? error.message : ""), 400);
    }
    const taxTransition = taxTransitionOptions
      ? simulateTaxTransition(snapshot.input, taxTransitionOptions, result)
      : undefined;
    const model = buildExportWorkbookModel(snapshot.input, result, {
      renewal,
      linkedAccount,
      ...(repactuation ? { repactuation } : {}),
      ...(readjustment ? { readjustment } : {}),
      ...(reequilibrium ? { reequilibrium } : {}),
      ...(taxTransition ? { taxTransition } : {}),
      ...(orgHeader ? { orgHeader } : {}),
      ...(snapshot.procurement ? { procurement: snapshot.procurement } : {}),
    });
    return exportResponse(model, format);
  } catch (error) {
    if (error instanceof RequestProblem) return Response.json({ error: error.message }, { status: error.status });
    console.error("Falha ao gerar exportação XLSX:", error instanceof Error ? error.name : "erro desconhecido");
    return Response.json({ error: "Não foi possível gerar a planilha XLSX." }, { status: 500 });
  }
}
