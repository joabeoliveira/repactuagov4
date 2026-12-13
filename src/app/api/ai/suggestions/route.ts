import { getAuth } from "@/server/auth";
import { consumeQuota } from "@/server/quota";
import { research } from "@/server/research";
import { isTrustedOrigin } from "@/server/request-origin";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(request: Request) {
  try {
    if (!isTrustedOrigin(request.headers.get("origin"), process.env.BETTER_AUTH_URL)) {
      return Response.json({ error: "Origem não autorizada." }, { status: 403 });
    }
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session) return Response.json({ error: "Entre na sua conta para pesquisar." }, { status: 401 });
    const body: unknown = await request.json();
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
    if (!process.env.OPENAI_API_KEY && !process.env.DEEPSEEK_API_KEY) {
      return Response.json({ error: "Nenhuma chave de IA foi configurada no servidor." }, { status: 503 });
    }
    if (!await consumeQuota(session.user.id)) {
      return Response.json({ error: "Limite diário atingido. Solicite ao administrador uma alteração." }, { status: 429 });
    }
    const scopedQuery = categories?.length
      ? `${body.query.trim()} (categoria(s) permitidas: ${categories.join(", ")})`
      : body.query.trim();
    return Response.json(await research(scopedQuery, fetch, categories));
  } catch (error) {
    console.error("Falha na pesquisa de insumos:", error);
    return Response.json({ error: "Pesquisa indisponível. Confira a configuração ou tente novamente." }, { status: 503 });
  }
}
