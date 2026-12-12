import { Pool } from "pg";

let pool: Pool | undefined;

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurada.");
  return pool ??= new Pool({ connectionString: process.env.DATABASE_URL });
}

export async function consumeQuota(userId: string): Promise<boolean> {
  const result = await database().query(
    `INSERT INTO ai_daily_usage (user_id, usage_date, count)
     SELECT $1, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 1
     WHERE COALESCE((SELECT daily_limit FROM ai_user_limits WHERE user_id = $1), 30) > 0
     ON CONFLICT (user_id, usage_date) DO UPDATE SET count = ai_daily_usage.count + 1
     WHERE ai_daily_usage.count < COALESCE((SELECT daily_limit FROM ai_user_limits WHERE user_id = $1), 30)
     RETURNING count`,
    [userId],
  );
  return result.rowCount === 1;
}
