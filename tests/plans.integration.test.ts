import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createDemoInput } from "../src/app/demo-input";
import { createTaxProfileDrafts } from "../src/app/tax-profiles";
import { DELETE as archivePlan, GET as getPlan, POST as createVersion } from "../src/app/api/plans/[planId]/route";
import { GET as listPlans, POST as createPlan } from "../src/app/api/plans/route";
import { getAuth } from "../src/server/auth";
import { database } from "../src/server/quota";
import { assertIsolatedIntegrationDatabase } from "./integration-database";

const baseUrl = process.env.BETTER_AUTH_URL ?? "";
const origin = new URL(baseUrl).origin;
assertIsolatedIntegrationDatabase();

function snapshot(calculationId: string) {
  return {
    schemaVersion: 1,
    engineVersion: "integration-test",
    input: { ...createDemoInput(), calculationId },
    taxProfileDrafts: createTaxProfileDrafts(),
    manuallyAdjustedCoverage: [],
    activeStep: 1 as const,
    expandedModules: [],
    auditNotes: {},
    benefitReferences: {},
    cctRecords: [],
  };
}

function postRequest(path: string, body: object, cookie?: string) {
  return new Request(`${origin}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

function getRequest(path: string, cookie: string) {
  return new Request(`${origin}${path}`, { headers: { origin, cookie } });
}

function deleteRequest(path: string, cookie: string) {
  return new Request(`${origin}${path}`, { method: "DELETE", headers: { origin, cookie } });
}

async function createSignedInUser(label: string) {
  const auth = getAuth();
  const email = `${label}-${randomUUID()}@example.test`;
  const password = "integration-test-password-123";
  await auth.api.createUser({ body: { email, password, name: label, role: "user" } });
  const response = await auth.handler(new Request(`${origin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ email, password }),
  }));
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie");
  assert.ok(cookie);
  return cookie;
}

test("cria, versiona, isola, lê e arquiva planilhas pelo proprietário", async () => {
  await (await getAuth().$context).runMigrations();
  const ownerCookie = await createSignedInUser("owner");
  const otherCookie = await createSignedInUser("other");

  const creation = await createPlan(postRequest("/api/plans", {
    title: "Cenário de integração v1",
    snapshot: snapshot("integration-v1"),
  }, ownerCookie));
  assert.equal(creation.status, 201);
  const created = await creation.json() as { id: string; currentVersion: number };
  assert.equal(created.currentVersion, 1);

  const ownerList = await listPlans(getRequest("/api/plans", ownerCookie));
  assert.equal((await ownerList.json() as { plans: unknown[] }).plans.length, 1);
  const otherList = await listPlans(getRequest("/api/plans", otherCookie));
  assert.equal((await otherList.json() as { plans: unknown[] }).plans.length, 0);
  assert.equal((await getPlan(getRequest(`/api/plans/${created.id}`, otherCookie), { params: Promise.resolve({ planId: created.id }) })).status, 404);

  const version = await createVersion(postRequest(`/api/plans/${created.id}`, {
    title: "Cenário de integração v2",
    snapshot: snapshot("integration-v2"),
  }, ownerCookie), { params: Promise.resolve({ planId: created.id }) });
  assert.equal(version.status, 200);
  assert.equal((await version.json() as { currentVersion: number }).currentVersion, 2);

  const read = await getPlan(getRequest(`/api/plans/${created.id}`, ownerCookie), { params: Promise.resolve({ planId: created.id }) });
  assert.equal(read.status, 200);
  const readBody = await read.json() as { plan: { title: string; currentVersion: number; snapshot: { input: { calculationId: string } } } };
  assert.equal(readBody.plan.title, "Cenário de integração v2");
  assert.equal(readBody.plan.currentVersion, 2);
  assert.equal(readBody.plan.snapshot.input.calculationId, "integration-v2");
  const versionRows = await database().query("SELECT version_number FROM plan_versions WHERE plan_id = $1 ORDER BY version_number", [created.id]);
  assert.deepEqual(versionRows.rows.map((row) => row.version_number), [1, 2]);

  assert.equal((await archivePlan(deleteRequest(`/api/plans/${created.id}`, otherCookie), { params: Promise.resolve({ planId: created.id }) })).status, 404);
  assert.equal((await archivePlan(deleteRequest(`/api/plans/${created.id}`, ownerCookie), { params: Promise.resolve({ planId: created.id }) })).status, 200);
  assert.equal((await getPlan(getRequest(`/api/plans/${created.id}`, ownerCookie), { params: Promise.resolve({ planId: created.id }) })).status, 404);
  assert.equal(((await (await listPlans(getRequest("/api/plans", ownerCookie))).json()) as { plans: unknown[] }).plans.length, 0);
});
