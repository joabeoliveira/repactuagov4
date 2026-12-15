import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getAuth } from "../src/server/auth";
import { consumeAnonymousAiQuota, consumeQuota, database } from "../src/server/quota";
import { GET as ready } from "../src/app/api/health/ready/route";
import { POST as setLimit } from "../src/app/api/ai/limit/route";
import { POST as suggest } from "../src/app/api/ai/suggestions/route";
import { assertIsolatedIntegrationDatabase } from "./integration-database";

assertIsolatedIntegrationDatabase();

test("restringe cadastro público e exige administrador para cadastrar usuários", async () => {
  const auth = getAuth();
  await (await auth.$context).runMigrations();
  const email = `usuario-${randomUUID()}@example.test`;
  const password = "only-for-local-testing-123";
  await auth.api.createUser({ body: { email, password, name: "Usuário de teste", role: "user" } });
  const origin = process.env.BETTER_AUTH_URL!;
  const post = (path: string, body: object, cookie?: string) => auth.handler(new Request(`${origin}/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  }));
  const signup = await post("/sign-up/email", { name: "Não autorizado", email: `outro-${email}`, password });
  assert.notEqual(signup.status, 200);
  const login = await post("/sign-in/email", { email, password });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie");
  assert.ok(cookie);
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(session?.user.email, email);
  const create = await post("/admin/create-user", { email: `novo-${email}`, password, name: "Outra pessoa" }, cookie);
  assert.equal(create.status, 403);
  const jsonRequest = (path: string, value: object, authCookie?: string, requestOrigin = origin) => new Request(`${origin}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: requestOrigin, ...(authCookie ? { cookie: authCookie } : {}) },
    body: JSON.stringify(value),
  });
  const providerKeys = ["OPENAI_API_KEY", "DEEPSEEK_API_KEY", "GEMINI_API_KEY"] as const;
  const savedProviderKeys = Object.fromEntries(providerKeys.map((key) => [key, process.env[key]]));
  for (const key of providerKeys) delete process.env[key];
  try {
    assert.equal((await suggest(jsonRequest("/api/ai/suggestions", { query: "uniformes" }))).status, 200);
    assert.equal((await suggest(jsonRequest("/api/ai/suggestions", { query: "uniformes" }, cookie, "https://attacker.invalid"))).status, 403);
    assert.equal((await suggest(jsonRequest("/api/ai/suggestions", { query: "  " }, cookie))).status, 400);
    assert.equal((await suggest(jsonRequest("/api/ai/suggestions", { query: "uniformes" }, cookie))).status, 200);
  } finally {
    for (const key of providerKeys) {
      const value = savedProviderKeys[key];
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
  assert.equal((await setLimit(jsonRequest("/api/ai/limit", { userId: session!.user.id, limit: 2 }, cookie))).status, 403);
  const adminEmail = `admin-${randomUUID()}@example.test`;
  await auth.api.createUser({ body: { email: adminEmail, password, name: "Administrador", role: "admin" } });
  const adminLogin = await post("/sign-in/email", { email: adminEmail, password });
  const adminCookie = adminLogin.headers.get("set-cookie");
  assert.ok(adminCookie);
  const users = await auth.handler(new Request(`${origin}/api/auth/admin/list-users?limit=100`, {
    headers: { cookie: adminCookie },
  }));
  assert.equal(users.status, 200);
  const created = await post("/admin/create-user", { email: `novo-${email}`, password, name: "Nova pessoa", role: "user" }, adminCookie);
  assert.equal(created.status, 200);
  assert.equal((await setLimit(jsonRequest("/api/ai/limit", { userId: session!.user.id, limit: 2 }, adminCookie))).status, 200);
  await database().query("DELETE FROM ai_daily_usage WHERE user_id = $1", [session!.user.id]);
  const attempts = await Promise.all(Array.from({ length: 5 }, () => consumeQuota(session!.user.id)));
  assert.equal(attempts.filter(Boolean).length, 2);
});

test("readiness confirma conectividade com PostgreSQL e cota anônima é compartilhada", async () => {
  assert.equal((await ready()).status, 200);
  const key = `integration-${randomUUID()}`;
  const attempts = await Promise.all(Array.from({ length: 110 }, () => consumeAnonymousAiQuota(key)));
  assert.equal(attempts.filter(Boolean).length, 100);
  assert.equal(attempts.filter((allowed) => !allowed).length, 10);
});
