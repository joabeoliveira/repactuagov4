import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { Pool } from "pg";

function createAuth() {
  const { DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL } = process.env;
  if (!DATABASE_URL || !BETTER_AUTH_SECRET || BETTER_AUTH_SECRET.length < 32 || !BETTER_AUTH_URL) {
    throw new Error("Configure DATABASE_URL, BETTER_AUTH_URL e BETTER_AUTH_SECRET com pelo menos 32 caracteres.");
  }
  if (process.env.NODE_ENV === "production" && new URL(BETTER_AUTH_URL).protocol !== "https:") {
    throw new Error("BETTER_AUTH_URL deve usar HTTPS em produção.");
  }
  return betterAuth({
    database: new Pool({ connectionString: DATABASE_URL, max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 10000 }),
    secret: BETTER_AUTH_SECRET,
    baseURL: BETTER_AUTH_URL,
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    plugins: [admin()],
    rateLimit: { enabled: process.env.NODE_ENV !== "test", storage: "database", window: 60, max: 30 },
    advanced: { ipAddress: { ipAddressHeaders: [] }, useSecureCookies: new URL(BETTER_AUTH_URL).protocol === "https:" },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth(): ReturnType<typeof createAuth> {
  return instance ??= createAuth();
}
