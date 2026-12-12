import { getAuth } from "@/server/auth";
import { consumeQuota } from "@/server/quota";
import { research } from "@/server/research";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL ?? "").origin) {
      return Response.json({ error: "Origem não autorizada." }, { status: 403 });
    }
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session) return Response.json({ error: "Entre na sua conta para pesquisar." }, { status: 401 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || !("query" in body) || typeof body.query !== "string" ||
      body.query.trim().length < 3 || body.query.length > 200) {
      return Response.json({ error: "Descreva a pesquisa em 3 a 200 caracteres." }, { status: 400 });
    }
    if (!process.env.OPENAI_API_KEY && !process.env.DEEPSEEK_API_KEY && !process.env.GEMINI_API_KEY) {
      return Response.json({ error: "Nenhuma chave de IA foi configurada no servidor." }, { status: 503 });
    }
    if (!await consumeQuota(session.user.id)) {
      return Response.json({ error: "Limite diário atingido. Solicite ao administrador uma alteração." }, { status: 429 });
    }
    return Response.json(await research(body.query.trim()));
  } catch (error) {
    console.error("Falha na pesquisa de insumos:", error);
    return Response.json({ error: "Pesquisa indisponível. Confira a configuração ou tente novamente." }, { status: 503 });
  }
}
