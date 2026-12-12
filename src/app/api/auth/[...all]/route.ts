import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth";

export const runtime = "nodejs";

async function handle(request: Request) {
  try {
    const path = new URL(request.url).pathname;
    const allowed = request.method === "GET"
      ? ["/api/auth/get-session", "/api/auth/admin/list-users"]
      : ["/api/auth/sign-in/email", "/api/auth/sign-out", "/api/auth/admin/create-user", "/api/auth/admin/set-user-password", "/api/auth/admin/revoke-user-sessions"];
    if (!allowed.includes(path)) return Response.json({ message: "Operação indisponível." }, { status: 404 });
    if (path === "/api/auth/admin/create-user" || path === "/api/auth/admin/set-user-password") {
      const body: unknown = await request.clone().json();
      const key = path.endsWith("create-user") ? "password" : "newPassword";
      if (!body || typeof body !== "object" || !(key in body) ||
        typeof body[key as keyof typeof body] !== "string" ||
        (body[key as keyof typeof body] as string).length < 12 ||
        (body[key as keyof typeof body] as string).length > 128) {
        return Response.json({ message: "A senha deve ter entre 12 e 128 caracteres." }, { status: 400 });
      }
    }
    const handler = toNextJsHandler(getAuth());
    return await (request.method === "GET" ? handler.GET(request) : handler.POST(request));
  } catch (error) {
    console.error("Não foi possível processar a autenticação:", error);
    return Response.json({ message: "Autenticação indisponível. Verifique a configuração do servidor." }, { status: 503 });
  }
}

export const GET = handle;
export const POST = handle;
