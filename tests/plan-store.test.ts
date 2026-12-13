import assert from "node:assert/strict";
import test from "node:test";
import { PlanRequestError, parsePlanPayload } from "../src/server/plan-store";

const MAX_SNAPSHOT_BYTES = 512 * 1024;

function request(body: BodyInit, headers?: HeadersInit): Request {
  return new Request("http://localhost/api/plans", {
    method: "POST",
    headers: { "content-type": "application/json", ...Object.fromEntries(new Headers(headers)) },
    body,
  });
}

test("rejeita Content-Length acima de 512 KB antes de ler o corpo", async () => {
  const req = request("{}", { "content-length": String(MAX_SNAPSHOT_BYTES + 1) });
  await assert.rejects(parsePlanPayload(req), (error: unknown) =>
    error instanceof PlanRequestError && error.status === 413,
  );
});

test("aplica o limite de 512 KB ao fluxo mesmo sem Content-Length", async () => {
  const req = request(new Uint8Array(MAX_SNAPSHOT_BYTES + 1));
  await assert.rejects(parsePlanPayload(req), (error: unknown) =>
    error instanceof PlanRequestError && error.status === 413,
  );
});

test("responde erro de cliente para UTF-8 invÃ¡lido e JSON malformado", async () => {
  await assert.rejects(parsePlanPayload(request(new Uint8Array([0xff]))), (error: unknown) =>
    error instanceof PlanRequestError && error.status === 400,
  );
  await assert.rejects(parsePlanPayload(request("{")), (error: unknown) =>
    error instanceof PlanRequestError && error.status === 400,
  );
});
