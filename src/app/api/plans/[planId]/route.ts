import { database } from "@/server/quota";
import { currentUserId, handlePlanRequestError, hasTrustedOrigin, parsePlanPayload } from "@/server/plan-store";

export const runtime = "nodejs";

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function GET(request: Request, { params }: { params: Promise<{ planId: string }> }) {
  try {
    const userId = await currentUserId(request);
    if (!userId) return Response.json({ error: "Entre na sua conta para abrir planilhas salvas." }, { status: 401 });
    const { planId } = await params;
    if (!validId(planId)) return Response.json({ error: "Planilha não encontrada." }, { status: 404 });
    const result = await database().query(
      `SELECT d.id, d.title, d.current_version AS "currentVersion", d.updated_at AS "updatedAt",
              v.snapshot_json AS snapshot, v.engine_version AS "engineVersion"
       FROM plan_documents d
       JOIN plan_versions v ON v.plan_id = d.id AND v.version_number = d.current_version
       WHERE d.id = $1 AND d.owner_user_id = $2 AND d.archived_at IS NULL
       LIMIT 1`,
      [planId, userId],
    );
    if (!result.rowCount) return Response.json({ error: "Planilha não encontrada." }, { status: 404 });
    return Response.json({ plan: result.rows[0] });
  } catch (error) {
    return handlePlanRequestError(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ planId: string }> }) {
  if (!hasTrustedOrigin(request)) return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  try {
    const userId = await currentUserId(request);
    if (!userId) return Response.json({ error: "Entre na sua conta para salvar a planilha." }, { status: 401 });
    const { planId } = await params;
    if (!validId(planId)) return Response.json({ error: "Planilha não encontrada." }, { status: 404 });
    const { title, snapshot } = await parsePlanPayload(request);
    const client = await database().connect();
    try {
      await client.query("BEGIN");
      const document = await client.query(
        `SELECT current_version AS "currentVersion" FROM plan_documents
         WHERE id = $1 AND owner_user_id = $2 AND archived_at IS NULL FOR UPDATE`,
        [planId, userId],
      );
      if (!document.rowCount) {
        await client.query("ROLLBACK");
        return Response.json({ error: "Planilha não encontrada." }, { status: 404 });
      }
      const nextVersion = Number(document.rows[0].currentVersion) + 1;
      await client.query(
        `INSERT INTO plan_versions (plan_id, version_number, snapshot_json, engine_version, created_by)
         VALUES ($1, $2, $3::jsonb, $4, $5)`,
        [planId, nextVersion, JSON.stringify(snapshot), snapshot.engineVersion, userId],
      );
      await client.query(
        `UPDATE plan_documents SET title = $1, current_version = $2, updated_at = now()
         WHERE id = $3 AND owner_user_id = $4 AND archived_at IS NULL`,
        [title, nextVersion, planId, userId],
      );
      await client.query("COMMIT");
      return Response.json({ id: planId, title, currentVersion: nextVersion });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    return handlePlanRequestError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ planId: string }> }) {
  if (!hasTrustedOrigin(request)) return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  try {
    const userId = await currentUserId(request);
    if (!userId) return Response.json({ error: "Entre na sua conta para arquivar planilhas." }, { status: 401 });
    const { planId } = await params;
    if (!validId(planId)) return Response.json({ error: "Planilha não encontrada." }, { status: 404 });
    const result = await database().query(
      `UPDATE plan_documents SET archived_at = now(), updated_at = now()
       WHERE id = $1 AND owner_user_id = $2 AND archived_at IS NULL RETURNING id`,
      [planId, userId],
    );
    if (!result.rowCount) return Response.json({ error: "Planilha não encontrada." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) {
    return handlePlanRequestError(error);
  }
}
