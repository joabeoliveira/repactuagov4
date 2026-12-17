import { getAuth } from "@/server/auth";
import { CctCatalogError, parseCctCatalogInput } from "@/server/cct-catalog";
import { database } from "@/server/quota";
import { isTrustedOrigin } from "@/server/request-origin";

export const runtime = "nodejs";

async function readLimitedBody(request: Request): Promise<string> {
  if (Number(request.headers.get("content-length") ?? 0) > 8192) throw new CctCatalogError("A referência excede o tamanho permitido.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new CctCatalogError("Envie uma referência de CCT válida.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        throw new CctCatalogError("A referência excede o tamanho permitido.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)); }
  catch { throw new CctCatalogError("O conteúdo deve usar UTF-8 válido.", 400); }
}

function boundedInteger(value: string | null, fallback: number, max: number): number | null {
  if (value === null || value === "") return fallback;
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= max ? parsed : null;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const page = boundedInteger(url.searchParams.get("page"), 1, 1000000);
    const pageSize = boundedInteger(url.searchParams.get("pageSize"), 20, 50);
    const state = (url.searchParams.get("state") ?? "").trim().toUpperCase();
    const query = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    if (page === null || pageSize === null || (state && !/^[A-Z]{2}$/.test(state))) {
      return Response.json({ error: "Informe filtros e paginação válidos." }, { status: 400 });
    }
    const parameters: unknown[] = [];
    const where: string[] = [];
    if (state) { parameters.push(state); where.push(`state = $${parameters.length}`); }
    if (query) {
      parameters.push(`%${query.replace(/[\\%_]/g, "\\$&")}%`);
      const index = parameters.length;
      where.push(`(mediator_registration ILIKE $${index} ESCAPE E'\\\\' OR labor_union_category ILIKE $${index} ESCAPE E'\\\\' OR employer_union ILIKE $${index} ESCAPE E'\\\\' OR territorial_scope ILIKE $${index} ESCAPE E'\\\\')`);
    }
    const predicate = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const pool = database();
    const count = await pool.query(`SELECT count(*)::int AS total FROM cct_catalog ${predicate}`, parameters);
    const total = Number(count.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const offset = (page - 1) * pageSize;
    const result = await pool.query(`
      SELECT id, mediator_registration AS "mediatorRegistration",
        labor_union_category AS "laborUnionCategory", employer_union AS "employerUnion",
        state, valid_from::text AS "validFrom", valid_to::text AS "validTo",
        document_url AS "documentUrl", territorial_scope AS "territorialScope",
        review_note AS "reviewNote", 'PENDENTE_CONFERENCIA' AS status
      FROM cct_catalog ${predicate} ORDER BY state, mediator_registration, valid_from DESC
      LIMIT $${parameters.length + 1} OFFSET $${parameters.length + 2}
    `, [...parameters, pageSize, offset]);
    return Response.json({ records: result.rows, page, pageSize, total, totalPages });
  } catch (error) {
    console.error("Falha ao consultar catálogo de CCTs:", error instanceof Error ? error.name : "erro desconhecido");
    return Response.json({ error: "Não foi possível consultar a biblioteca compartilhada." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request.headers.get("origin"), process.env.BETTER_AUTH_URL)) {
    return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  }
  try {
    const session = await getAuth().api.getSession({ headers: request.headers });
    if (!session) return Response.json({ error: "Entre na sua conta para compartilhar uma referência." }, { status: 401 });
    const body = await readLimitedBody(request);
    let value: unknown;
    try { value = JSON.parse(body); }
    catch { throw new CctCatalogError("Envie uma referência de CCT válida.", 400); }
    const input = parseCctCatalogInput(value);
    const result = await database().query(`
      INSERT INTO cct_catalog (
        mediator_registration, labor_union_category, employer_union, state, valid_from, valid_to,
        document_url, territorial_scope, review_note, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING id, mediator_registration AS "mediatorRegistration",
        labor_union_category AS "laborUnionCategory", employer_union AS "employerUnion",
        state, valid_from::text AS "validFrom", valid_to::text AS "validTo",
        document_url AS "documentUrl", territorial_scope AS "territorialScope",
        review_note AS "reviewNote", 'PENDENTE_CONFERENCIA' AS status
    `, [input.mediatorRegistration, input.laborUnionCategory, input.employerUnion, input.state,
      input.validFrom, input.validTo, input.documentUrl, input.territorialScope, input.reviewNote, session.user.id]);
    return Response.json({ record: result.rows[0] }, { status: 201 });
  } catch (error) {
    if (error instanceof CctCatalogError) return Response.json({ error: error.message }, { status: error.status });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return Response.json({ error: "Esta referência já está na biblioteca compartilhada." }, { status: 409 });
    }
    console.error("Falha ao compartilhar CCT:", error instanceof Error ? error.name : "erro desconhecido");
    return Response.json({ error: "Não foi possível compartilhar a referência." }, { status: 503 });
  }
}
