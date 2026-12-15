import { Pool } from "pg";
import { ANONYMOUS_AI_DAILY_LIMIT, DEFAULT_AI_DAILY_LIMIT } from "@/server/ai-constants";

let pool: Pool | undefined;

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurada.");
  return pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 10000 });
}

/** Shared, atomic anonymous limit. Only a hash of the client address is retained. */
export async function consumeAnonymousAiQuota(clientKey: string): Promise<boolean> {
  const result = await database().query(
    `INSERT INTO ai_anonymous_daily_usage (client_hash, usage_date, count)
     VALUES ($1, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 1)
     ON CONFLICT (client_hash, usage_date) DO UPDATE SET count = ai_anonymous_daily_usage.count + 1
     WHERE ai_anonymous_daily_usage.count < $2
     RETURNING count`,
    [clientKey, ANONYMOUS_AI_DAILY_LIMIT],
  );
  if (Math.random() < 0.02) {
    void database().query(`DELETE FROM ai_anonymous_daily_usage WHERE usage_date < (now() AT TIME ZONE 'America/Sao_Paulo')::date - 7`).catch(() => undefined);
  }
  return result.rowCount === 1;
}

export async function consumeQuota(userId: string): Promise<boolean> {
  const result = await database().query(
    `INSERT INTO ai_daily_usage (user_id, usage_date, count)
     SELECT $1, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 1
     WHERE COALESCE((SELECT daily_limit FROM ai_user_limits WHERE user_id = $1), $2) > 0
     ON CONFLICT (user_id, usage_date) DO UPDATE SET count = ai_daily_usage.count + 1
     WHERE ai_daily_usage.count < COALESCE((SELECT daily_limit FROM ai_user_limits WHERE user_id = $1), $2)
     RETURNING count`,
    [userId, DEFAULT_AI_DAILY_LIMIT],
  );
  return result.rowCount === 1;
}
