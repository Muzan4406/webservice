import assert from "node:assert/strict";
import test from "node:test";
import { CreateWithdrawalBody } from "@workspace/api-zod";
import { isValidWithdrawalAmount, normalizeTogoPhone } from "./withdrawal-validation";

const validWithdrawal = {
  amount: 5000,
  phone: "71935494",
  country: "Togo",
  operator: "mixx_by_yas",
  code: "ABC123",
  playerId: "1772973749",
} as const;

test("accepts a withdrawal request with a supported mobile wallet", () => {
  assert.equal(CreateWithdrawalBody.safeParse(validWithdrawal).success, true);
});

test("limits new requests to Moov and Mixx by Yas", () => {
  assert.equal(CreateWithdrawalBody.safeParse({ ...validWithdrawal, operator: "tmoney" }).success, false);
  assert.equal(CreateWithdrawalBody.safeParse({ ...validWithdrawal, operator: "flooz" }).success, false);
});

test("requires a player ID and a withdrawal code", () => {
  const { playerId: _playerId, ...withoutPlayerId } = validWithdrawal;
  const { code: _code, ...withoutCode } = validWithdrawal;
  assert.equal(CreateWithdrawalBody.safeParse(withoutPlayerId).success, false);
  assert.equal(CreateWithdrawalBody.safeParse(withoutCode).success, false);
});

test("accepts only positive whole-number withdrawal amounts", () => {
  assert.equal(isValidWithdrawalAmount(5000), true);
  assert.equal(isValidWithdrawalAmount(0), false);
  assert.equal(isValidWithdrawalAmount(5000.5), false);
});

test("normalizes local Togo numbers and an optional +228 prefix", () => {
  assert.equal(normalizeTogoPhone("71 93 54 94"), "71935494");
  assert.equal(normalizeTogoPhone("+228 71 93 54 94"), "71935494");
  assert.equal(normalizeTogoPhone("1234567"), null);
  assert.equal(normalizeTogoPhone("123456789"), null);
});
