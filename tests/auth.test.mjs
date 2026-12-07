import test from "node:test";
import assert from "node:assert/strict";
import { createSession, passwordMatches, verifySession } from "../worker/auth.js";

test("admin password comparison accepts only exact value", () => {
  assert.equal(passwordMatches("correct horse", "correct horse"), true);
  assert.equal(passwordMatches("Correct horse", "correct horse"), false);
  assert.equal(passwordMatches("", "correct horse"), false);
  assert.equal(passwordMatches("", ""), false);
});

test("signed admin sessions reject tampering", async () => {
  const token = await createSession("test-secret");
  assert.equal(await verifySession(token, "test-secret"), true);
  assert.equal(await verifySession(`${token}x`, "test-secret"), false);
  assert.equal(await verifySession(token, "different-secret"), false);
});
