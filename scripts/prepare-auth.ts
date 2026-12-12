import { getAuth } from "../src/server/auth";
import { database } from "../src/server/quota";

const auth = getAuth();
await (await auth.$context).runMigrations();
await database().query(`
  CREATE TABLE IF NOT EXISTS ai_user_limits (
    user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    daily_limit integer NOT NULL CHECK (daily_limit BETWEEN 0 AND 10000)
  );
  CREATE TABLE IF NOT EXISTS ai_daily_usage (
    user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    usage_date date NOT NULL,
    count integer NOT NULL CHECK (count >= 0),
    PRIMARY KEY (user_id, usage_date)
  );
`);
console.log("Estrutura de autenticação preparada.");
await database().end();
