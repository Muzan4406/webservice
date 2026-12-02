import assert from "node:assert/strict";
import test from "node:test";
import { findMatchInFixtureListCache, getEffectiveFootballCacheExpiry } from "./football-match-cache.js";

const fixturePayload = (id: number, homeName: string) => ({
  response: [{
    fixture: {
      id,
      date: "2026-12-02T18:00:00+00:00",
      timestamp: 1796234400,
      status: { short: "1H", long: "First Half", elapsed: 12 },
    },
    league: { id: 39, name: "Premier League", country: "England" },
    teams: {
      home: { id: 1, name: homeName },
      away: { id: 2, name: "Away FC" },
    },
    goals: { home: 1, away: 0 },
  }],
});

test("finds a fixture in a fresh list cache without another provider request", () => {
  const now = new Date("2026-12-02T18:10:00.000Z");
  const result = findMatchInFixtureListCache([{
    payload: fixturePayload(123, "Home FC"),
    fetchedAt: new Date("2026-12-02T18:09:00.000Z"),
    expiresAt: new Date("2026-12-02T18:30:00.000Z"),
  }], 123, now);

  assert.equal(result?.data.id, 123);
  assert.equal(result?.data.home.name, "Home FC");
  assert.equal(result?.isStale, false);
});

test("prefers the newest matching fixture and marks expired cache stale", () => {
  const result = findMatchInFixtureListCache([
    {
      payload: fixturePayload(123, "Older Home"),
      fetchedAt: new Date("2026-12-02T18:00:00.000Z"),
      expiresAt: new Date("2026-12-02T18:05:00.000Z"),
    },
    {
      payload: fixturePayload(123, "Newer Home"),
      fetchedAt: new Date("2026-12-02T18:08:00.000Z"),
      expiresAt: new Date("2026-12-02T18:09:00.000Z"),
    },
  ], 123, new Date("2026-12-02T18:10:00.000Z"));

  assert.equal(result?.data.home.name, "Newer Home");
  assert.equal(result?.isStale, true);
});

test("returns no cache entry when the fixture is absent", () => {
  assert.equal(findMatchInFixtureListCache([], 123), null);
});

test("does not keep old cache fresh beyond a newly shortened quota interval", () => {
  const fetchedAt = new Date("2026-12-02T18:00:00.000Z");
  const persistedExpiry = new Date("2026-12-02T19:45:00.000Z");
  const effectiveExpiry = getEffectiveFootballCacheExpiry(fetchedAt, persistedExpiry, 1_235);

  assert.equal(effectiveExpiry.toISOString(), "2026-12-02T18:20:35.000Z");
});
