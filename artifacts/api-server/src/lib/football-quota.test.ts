import assert from "node:assert/strict";
import test from "node:test";
import {
  FALLBACK_DAILY_BUDGET,
  getConfiguredFootballDailyBudget,
  getFootballLiveRefreshSeconds,
  reserveFootballQuotaToken,
} from "./football-quota";

test("uses a safety margin below the provider limit and caps unknown plans", () => {
  assert.equal(getConfiguredFootballDailyBudget(100, 0), 70);
  assert.equal(getConfiguredFootballDailyBudget(100, 80), 70);
  assert.equal(getConfiguredFootballDailyBudget(100, 50), 50);
  assert.equal(getConfiguredFootballDailyBudget(null, 0), FALLBACK_DAILY_BUDGET);
  assert.equal(getConfiguredFootballDailyBudget(null, 500), FALLBACK_DAILY_BUDGET);
});

test("allows only a bounded initial burst and refills quota tokens gradually", () => {
  const start = new Date("2026-11-30T00:00:00.000Z");
  let state = { tokens: 0, updatedAt: null as Date | null };
  const firstFour = Array.from({ length: 4 }, () => {
    const result = reserveFootballQuotaToken(state, 40, start);
    state = { tokens: result.tokens, updatedAt: result.updatedAt };
    return result.allowed;
  });
  const fifth = reserveFootballQuotaToken(state, 40, start);
  assert.deepEqual(firstFour, [true, true, true, true]);
  assert.equal(fifth.allowed, false);
  assert.equal(fifth.nextRequestAt?.toISOString(), "2026-11-30T00:40:00.000Z");

  const nextSlot = reserveFootballQuotaToken(state, 40, fifth.nextRequestAt!);
  assert.equal(nextSlot.allowed, true);
});

test("does not accumulate unused tokens beyond the small burst cap", () => {
  const start = new Date("2026-11-30T00:00:00.000Z");
  const afterTwoDays = new Date("2026-12-02T00:00:00.000Z");
  let state = { tokens: 0, updatedAt: null as Date | null };
  for (let index = 0; index < 4; index += 1) {
    const result = reserveFootballQuotaToken(state, 40, start);
    state = { tokens: result.tokens, updatedAt: result.updatedAt };
  }
  const afterIdle = reserveFootballQuotaToken(state, 40, afterTwoDays);
  assert.equal(afterIdle.allowed, true);
  assert.equal(afterIdle.tokens, 3);
});

test("a single daily request cannot be spent repeatedly before the next UTC day", () => {
  const start = new Date("2026-11-30T12:00:00.000Z");
  const first = reserveFootballQuotaToken({ tokens: 0, updatedAt: null }, 1, start);
  assert.equal(first.allowed, true);
  const second = reserveFootballQuotaToken({ tokens: first.tokens, updatedAt: first.updatedAt }, 1, start);
  assert.equal(second.allowed, false);
  assert.equal(second.nextRequestAt?.toISOString(), "2026-12-01T00:00:00.000Z");
});

test("targets one score refresh per available daily request share", () => {
  assert.equal(getFootballLiveRefreshSeconds(40, 45), 2_160);
  assert.equal(getFootballLiveRefreshSeconds(70, 45), 1_235);
  assert.equal(getFootballLiveRefreshSeconds(0, 45), 86_400);
});
