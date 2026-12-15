import { database } from "@/server/quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await database().query(`
      SELECT
        to_regclass('"user"') IS NOT NULL AS auth_users,
        to_regclass('session') IS NOT NULL AS auth_sessions,
        to_regclass('ai_user_limits') IS NOT NULL AS user_limits,
        to_regclass('ai_daily_usage') IS NOT NULL AS user_quota,
        to_regclass('ai_anonymous_daily_usage') IS NOT NULL AS anonymous_quota,
        to_regclass('plan_documents') IS NOT NULL AS plans,
        to_regclass('plan_versions') IS NOT NULL AS plan_versions
    `);
    if (!Object.values(result.rows[0] ?? {}).every(Boolean)) {
      return Response.json({ status: "unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
    }
    return Response.json({ status: "ready" }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("Readiness check falhou:", error instanceof Error ? error.name : "erro desconhecido");
    return Response.json({ status: "unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
