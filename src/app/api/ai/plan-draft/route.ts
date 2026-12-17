import { generatePlanDraft } from "@/server/plan-draft";
import { getAuth } from "@/server/auth";
import { consumeQuota } from "@/server/quota";
import { anonymousAiClientKey, consumeAnonymousAiQuota } from "@/server/anonymous-ai-quota";
import { isTrustedOrigin } from "@/server/request-origin";

export const runtime = "nodejs";
export const maxDuration = 180;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function shortText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit;
}

export async function POST(request: Request) {
  try {
    if (!isTrustedOrigin(request.headers.get("origin"), process.env.BETTER_AUTH_URL)) {
      return Response.json({ error: "Origem não autorizada." }, { status: 403 });
    }

    const session = await getAuth().api.getSession({ headers: request.headers });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Envie um JSON válido para gerar a proposta." }, { status: 400 });
    }

    if (!isRecord(body) || typeof body.description !== "string" || body.description.trim().length < 5 || body.description.length > 1200) {
      return Response.json({ error: "Descreva a contratação em 5 a 1.200 caracteres." }, { status: 400 });
    }

    const municipality = shortText(body.municipality, 80) && body.municipality.trim().length > 0
      ? body.municipality.trim()
      : undefined;
    const referenceDate =
      typeof body.referenceDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.referenceDate)
        ? body.referenceDate
        : undefined;

    if (!process.env.OPENAI_API_KEY && !process.env.DEEPSEEK_API_KEY) {
      return Response.json({ error: "Nenhuma chave de IA foi configurada no servidor." }, { status: 503 });
    }

    const quotaAvailable = session
      ? await consumeQuota(session.user.id)
      : consumeAnonymousAiQuota(anonymousAiClientKey(request));

    if (!quotaAvailable) {
      return Response.json({ error: "Limite diário de 30 consultas atingido para esta rede." }, { status: 429 });
    }

    const result = await generatePlanDraft(body.description.trim(), { municipality, referenceDate });
    return Response.json(result);
  } catch (error) {
    console.error("Falha ao montar PCFP com IA:", error instanceof Error ? error.message : "erro desconhecido");
    return Response.json(
      { error: "Montagem com IA indisponível. Confira a configuração ou tente novamente." },
      { status: 503 },
    );
  }
}
