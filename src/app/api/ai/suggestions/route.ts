import { consumeAnonymousAiQuota, consumeQuota } from "@/server/quota";
import { ANONYMOUS_AI_DAILY_LIMIT, anonymousAiClientKey } from "@/server/anonymous-ai-quota";
import { getAuth } from "@/server/auth";
import { searchProcurementPrices } from "@/server/procurement-price-search";
import { searchDeepSeek } from "@/server/deepseek-search";
import type { ProcurementPriceRecord } from "@/server/procurement-price-search";
import type { DeepSeekSearchCandidate } from "@/server/deepseek-search";
import { estimatePrices, type AiPriceEstimate } from "@/server/price-estimates";
import { isTrustedOrigin } from "@/server/request-origin";
import { readJsonBody } from "@/server/request-json";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    if (!isTrustedOrigin(request.headers.get("origin"), process.env.BETTER_AUTH_URL)) {
      return Response.json({ error: "Origem não autorizada." }, { status: 403 });
    }
    const parsed = await readJsonBody(request, 8 * 1024);
    if (!parsed.ok) return parsed.response;
    const session = await getAuth().api.getSession({ headers: request.headers });
    const body = parsed.value;
    if (!body || typeof body !== "object" || !("query" in body) || typeof body.query !== "string" ||
      body.query.trim().length < 3 || body.query.length > 200) {
      return Response.json({ error: "Descreva a pesquisa em 3 a 200 caracteres." }, { status: 400 });
    }
    const categoryOptions = ["UNIFORMES_EPI", "MATERIAIS", "EQUIPAMENTOS"] as const;
    let categories: Array<(typeof categoryOptions)[number]> | undefined;
    if ("categories" in body && body.categories !== undefined) {
      if (!Array.isArray(body.categories) || body.categories.length === 0 || body.categories.length > 3 ||
        body.categories.some((category) => typeof category !== "string" || !categoryOptions.includes(category as (typeof categoryOptions)[number]))) {
        return Response.json({ error: "Categorias de pesquisa inválidas." }, { status: 400 });
      }
      categories = [...new Set(body.categories as Array<(typeof categoryOptions)[number]>)];
    }
    const quotaAvailable = session
      ? await consumeQuota(session.user.id)
      : await consumeAnonymousAiQuota(anonymousAiClientKey(request));
    if (!quotaAvailable) {
      return Response.json({ error: `Limite diário de ${ANONYMOUS_AI_DAILY_LIMIT} consultas atingido para esta rede.` }, { status: 429 });
    }
    const today = new Date();
    const dateTo = today.toISOString().slice(0, 10);
    const dateFrom = new Date(today.getTime() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const query = body.query.trim();
    const category = categories?.length === 1 ? categories[0] : null;
    let records: ProcurementPriceRecord[] = [];
    let procurementAvailable = true;
    try {
      records = await searchProcurementPrices({ query, dateFrom, dateTo, maxPages: 10 });
    } catch (error) {
      procurementAvailable = false;
      console.warn("Consulta estruturada ao PNCP indisponível:", error instanceof Error ? error.message : "erro desconhecido");
    }
    let references: DeepSeekSearchCandidate[] = [];
    let estimates: AiPriceEstimate[] = [];
    let estimationUnavailable = false;
    if (process.env.DEEPSEEK_API_KEY) {
      try {
        if (records.length === 0) {
          estimates = await estimatePrices(query, categories ?? ["UNIFORMES_EPI", "MATERIAIS", "EQUIPAMENTOS"], fetch);
        } else {
          references = await searchDeepSeek(query.slice(0, 128), process.env.DEEPSEEK_API_KEY, fetch, { count: 5 });
        }
      } catch (error) {
        estimationUnavailable = records.length === 0;
        console.warn("Busca DeepSeek indisponível:", error instanceof Error ? error.message : "erro desconhecido");
      }
    } else if (records.length === 0) {
      estimationUnavailable = true;
    }
    return Response.json({
      records: records.map((record) => ({ ...record, category })),
      references,
      estimates: estimates.map((estimate) => ({ ...estimate, category: category ?? estimate.category })),
      procurementAvailable,
      estimationUnavailable,
      providers: ["Compras.gov.br / PNCP", ...(process.env.DEEPSEEK_API_KEY ? [records.length === 0 ? "DeepSeek (estimativa orientativa)" : "DeepSeek Search"] : [])],
    });
  } catch (error) {
    console.error("Falha na pesquisa de insumos:", error);
    return Response.json({ error: "Pesquisa indisponível. Confira a configuração ou tente novamente." }, { status: 503 });
  }
}
