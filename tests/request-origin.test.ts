import test from "node:test";
import assert from "node:assert/strict";
import { isTrustedOrigin } from "../src/server/request-origin";

test("confere origem contra a URL configurada sem aceitar ausências ou URL malformada", () => {
  assert.equal(isTrustedOrigin("https://app.example.test", "https://app.example.test/path"), true);
  assert.equal(isTrustedOrigin("https://evil.example.test", "https://app.example.test"), false);
  assert.equal(isTrustedOrigin(null, "https://app.example.test"), false);
  assert.equal(isTrustedOrigin("https://app.example.test", undefined), false);
  assert.equal(isTrustedOrigin("invalid", "https://app.example.test"), false);
  assert.equal(isTrustedOrigin("https://app.example.test/path", "https://app.example.test"), false);
});
