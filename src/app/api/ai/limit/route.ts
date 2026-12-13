import { getAuth } from "@/server/auth";
import { database } from "@/server/quota";
import { isTrustedOrigin } from "@/server/request-origin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (!isTrustedOrigin(request.headers.get("origin"), process.env.BETTER_AUTH_URL)) {
      return Response.json({ error: "Origem não autorizada." }, { status: 403 });
    }
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session || session.user.role !== "admin") return Response.json({ error: "Acesso não autorizado." }, { status: 403 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || !("userId" in body) || !("limit" in body) ||
      typeof body.userId !== "string" || typeof body.limit !== "number" || !Number.isInteger(body.limit) ||
      body.limit < 0 || body.limit > 10000) {
      return Response.json({ error: "Informe usuário e limite entre 0 e 10000." }, { status: 400 });
    }
    await database().query(
      `INSERT INTO ai_user_limits (user_id, daily_limit) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET daily_limit = EXCLUDED.daily_limit`,
      [body.userId, body.limit],
    );
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Erro ao alterar limite de IA:", error);
    return Response.json({ error: "Não foi possível alterar o limite." }, { status: 503 });
  }
}
