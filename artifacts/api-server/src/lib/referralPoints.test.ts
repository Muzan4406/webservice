import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCommissionPoints,
  canTransitionPointDepositRequest,
} from "./referralPointsRules";

test("commission uses exact 1% calculation rounded down to whole points", () => {
  assert.equal(calculateCommissionPoints("99.99"), 0);
  assert.equal(calculateCommissionPoints("100.00"), 1);
  assert.equal(calculateCommissionPoints("199.99"), 1);
  assert.equal(calculateCommissionPoints("5000.00"), 50);
});

test("point request transitions keep completed and rejected terminal", () => {
  assert.equal(canTransitionPointDepositRequest("pending", "processing"), true);
  assert.equal(canTransitionPointDepositRequest("pending", "completed"), false);
  assert.equal(canTransitionPointDepositRequest("processing", "approved"), true);
  assert.equal(canTransitionPointDepositRequest("approved", "completed"), true);
  assert.equal(canTransitionPointDepositRequest("completed", "rejected"), false);
  assert.equal(canTransitionPointDepositRequest("rejected", "processing"), false);
});
