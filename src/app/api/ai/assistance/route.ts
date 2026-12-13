import { assistFields, isAssistanceCategory, isAssistanceField } from "@/server/field-assistance";
import { getAuth } from "@/server/auth";
import { consumeQuota } from "@/server/quota";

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
    const configuredOrigin = process.env.BETTER_AUTH_URL;
    if (!configuredOrigin || request.headers.get("origin") !== new URL(configuredOrigin).origin) {
      return Response.json({ error: "Origem não autorizada." }, { status: 403 });
    }
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session) return Response.json({ error: "Entre na sua conta para usar a ajuda com IA." }, { status: 401 });

    const body: unknown = await request.json();
    if (!isRecord(body) || !isAssistanceCategory(body.category) || !Array.isArray(body.fields) || body.fields.length === 0 || body.fields.length > 10) {
      return Response.json({ error: "Informe uma categoria e os campos que deseja revisar." }, { status: 400 });
    }
    const fields: Array<{ key: string; label: string; currentValue: string }> = [];
    const seen = new Set<string>();
    for (const field of body.fields) {
      if (!isRecord(field) || typeof field.key !== "string" || !isAssistanceField(body.category, field.key) ||
        !shortText(field.label, 80) || !shortText(field.currentValue, 180) || seen.has(field.key)) {
        return Response.json({ error: "Um dos campos enviados não é permitido ou está fora do limite." }, { status: 400 });
      }
      seen.add(field.key);
      fields.push({ key: field.key, label: field.label, currentValue: field.currentValue });
    }
    const context = isRecord(body.context) ? body.context : {};
    const postRole = shortText(context.postRole, 100) ? context.postRole : undefined;
    const municipality = shortText(context.municipality, 60) ? context.municipality : undefined;
    const referenceDate = typeof context.referenceDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(context.referenceDate) ? context.referenceDate : undefined;

    if (!process.env.OPENAI_API_KEY && !process.env.DEEPSEEK_API_KEY) {
      return Response.json({ error: "Nenhuma chave de IA foi configurada no servidor." }, { status: 503 });
    }
    if (!await consumeQuota(session.user.id)) {
      return Response.json({ error: "Limite diário de uso da IA atingido. Solicite ao administrador uma alteração." }, { status: 429 });
    }
    const result = await assistFields(body.category, fields, { postRole, municipality, referenceDate });
    return Response.json(result);
  } catch (error) {
    console.error("Falha na assistência de preenchimento:", error instanceof Error ? error.name : "erro desconhecido");
    return Response.json({ error: "Ajuda com IA indisponível. Confira a configuração ou tente novamente." }, { status: 503 });
  }
}
