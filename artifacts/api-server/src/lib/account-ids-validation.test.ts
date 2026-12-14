import test from "node:test";
import assert from "node:assert/strict";
import { CreateAccountIdBody, UpdateAccountIdBody } from "@workspace/api-zod";

test("saved 1xBet IDs require a name and account identifier", () => {
  assert.equal(CreateAccountIdBody.safeParse({ label: "Principal", accountId: "12345678" }).success, true);
  assert.equal(CreateAccountIdBody.safeParse({ label: "", accountId: "12345678" }).success, false);
  assert.equal(CreateAccountIdBody.safeParse({ label: "Principal", accountId: "" }).success, false);
  assert.equal(CreateAccountIdBody.safeParse({ label: "x".repeat(51), accountId: "12345678" }).success, false);
});

test("saved 1xBet ID updates use the same validation", () => {
  assert.equal(UpdateAccountIdBody.safeParse({ label: "Compte travail", accountId: "98765432" }).success, true);
  assert.equal(UpdateAccountIdBody.safeParse({ label: "", accountId: "98765432" }).success, false);
  assert.equal(UpdateAccountIdBody.safeParse({ label: "Compte", accountId: "x".repeat(101) }).success, false);
});
