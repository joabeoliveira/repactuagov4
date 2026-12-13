import { database } from "@/server/quota";
import { currentUserId, handlePlanRequestError, hasTrustedOrigin, parsePlanPayload } from "@/server/plan-store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const userId = await currentUserId(request);
    if (!userId) return Response.json({ error: "Entre na sua conta para abrir planilhas salvas." }, { status: 401 });
    const result = await database().query(
      `SELECT d.id, d.title, d.current_version AS "currentVersion", d.updated_at AS "updatedAt"
       FROM plan_documents d
       WHERE d.owner_user_id = $1 AND d.archived_at IS NULL
       ORDER BY d.updated_at DESC
       LIMIT 50`,
      [userId],
    );
    return Response.json({ plans: result.rows });
  } catch (error) {
    return handlePlanRequestError(error);
  }
}

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  try {
    const userId = await currentUserId(request);
    if (!userId) return Response.json({ error: "Entre na sua conta para salvar a planilha." }, { status: 401 });
    const { title, snapshot } = await parsePlanPayload(request);
    const client = await database().connect();
    try {
      await client.query("BEGIN");
      const document = await client.query(
        `INSERT INTO plan_documents (owner_user_id, title, current_version)
         VALUES ($1, $2, 1) RETURNING id`,
        [userId, title],
      );
      const id = document.rows[0].id as string;
      await client.query(
        `INSERT INTO plan_versions (plan_id, version_number, snapshot_json, engine_version, created_by)
         VALUES ($1, 1, $2::jsonb, $3, $4)`,
        [id, JSON.stringify(snapshot), snapshot.engineVersion, userId],
      );
      await client.query("COMMIT");
      return Response.json({ id, title, currentVersion: 1 }, { status: 201 });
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
