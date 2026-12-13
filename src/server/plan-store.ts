import { getAuth } from "./auth";
import { isPlanSnapshot, type PlanSnapshot } from "@/app/plan-snapshot";

const MAX_SNAPSHOT_BYTES = 512 * 1024;

export class PlanRequestError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export function hasTrustedOrigin(request: Request): boolean {
  const configuredOrigin = process.env.BETTER_AUTH_URL;
  if (!configuredOrigin) return false;
  try {
    return request.headers.get("origin") === new URL(configuredOrigin).origin;
  } catch {
    return false;
  }
}

export async function currentUserId(request: Request): Promise<string | null> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  return session?.user.id ?? null;
}

export async function parsePlanPayload(request: Request): Promise<{ title: string; snapshot: PlanSnapshot }> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_SNAPSHOT_BYTES) throw new PlanRequestError("A planilha excede o limite de 512 KB.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new PlanRequestError("Envie uma planilha válida.", 400);
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_SNAPSHOT_BYTES) {
        await reader.cancel();
        throw new PlanRequestError("A planilha excede o limite de 512 KB.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  let raw: string;
  try { raw = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, totalBytes)); }
  catch { throw new PlanRequestError("O conteúdo deve usar UTF-8 válido.", 400); }

  let body: unknown;
  try { body = JSON.parse(raw); }
  catch { throw new PlanRequestError("Envie uma planilha válida.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new PlanRequestError("Envie uma planilha válida.", 400);
  const record = body as Record<string, unknown>;
  if (typeof record.title !== "string" || !record.title.trim() || record.title.trim().length > 120) {
    throw new PlanRequestError("Informe um título de até 120 caracteres.", 400);
  }
  if (!isPlanSnapshot(record.snapshot)) throw new PlanRequestError("Os dados da planilha estão incompletos ou em formato incompatível.", 400);
  return { title: record.title.trim(), snapshot: record.snapshot };
}

export function handlePlanRequestError(error: unknown): Response {
  if (error instanceof PlanRequestError) return Response.json({ error: error.message }, { status: error.status });
  console.error("Falha ao acessar planilhas salvas:", error instanceof Error ? error.name : "erro desconhecido");
  return Response.json({ error: "Não foi possível acessar as planilhas salvas." }, { status: 503 });
}
