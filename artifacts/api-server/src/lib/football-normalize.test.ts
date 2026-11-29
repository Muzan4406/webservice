import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeLeagues,
  normalizeMatch,
  normalizeMatches,
  normalizeStatistics,
  classifyFootballStatus,
} from "./football-normalize";

const providerMatch = {
  fixture: {
    id: 777,
    date: "2026-11-29T18:00:00+00:00",
    timestamp: 1795975200,
    timezone: "Africa/Lome",
    venue: { name: "National Stadium", city: "Lomé" },
    referee: "Official",
    status: { short: "1H", long: "First Half", elapsed: 23, extra: null },
  },
  league: { id: 61, name: "Ligue 1", country: "France", flag: "https://example.test/fr.svg", logo: null, season: 2026, round: "Regular Season - 13" },
  teams: {
    home: { id: 10, name: "Home Club", logo: null, winner: null },
    away: { id: 20, name: "Away Club", logo: "https://example.test/away.png", winner: null },
  },
  goals: { home: 1, away: null },
  score: {
    halftime: { home: null, away: null },
    fulltime: { home: null, away: null },
    extratime: { home: null, away: null },
    penalty: { home: null, away: null },
  },
};

test("normalizes provider fixtures without inventing missing scores", () => {
  const match = normalizeMatch(providerMatch);
  assert.equal(match.id, 777);
  assert.equal(match.status.category, "live");
  assert.equal(match.status.elapsed, 23);
  assert.equal(match.goals.home, 1);
  assert.equal(match.goals.away, null);
  assert.equal(match.league.name, "Ligue 1");
  assert.equal(match.home.name, "Home Club");
});

test("filters out provider rows without fixture IDs", () => {
  assert.deepEqual(normalizeMatches({ response: [providerMatch, { fixture: {} }] }).map((match) => match.id), [777]);
  assert.deepEqual(normalizeMatches({ response: [] }), []);
});

test("pairs statistics by the home team ID, not response order", () => {
  const stats = normalizeStatistics({
    response: [
      { team: { id: 20 }, statistics: [{ type: "Ball Possession", value: "43%" }, { type: "Shots", value: 8 }] },
      { team: { id: 10 }, statistics: [{ type: "Ball Possession", value: "57%" }, { type: "Shots", value: 12 }] },
    ],
  }, 10);
  assert.deepEqual(stats, [
    { type: "Ball Possession", home: "57%", away: "43%" },
    { type: "Shots", home: 12, away: 8 },
  ]);
});

test("marks unavailable coverage false and preserves only provider seasons", () => {
  const leagues = normalizeLeagues({
    response: [{
      league: { id: 2, name: "League", type: "League", logo: null },
      country: { name: "Togo", code: "TG", flag: null },
      seasons: [{ year: 2026, current: true, coverage: { standings: true, fixtures: { events: true, statistics: { cards: true }, lineups: false } } }],
    }],
  });
  assert.equal(leagues[0].seasons[0].coverage.events, true);
  assert.equal(leagues[0].seasons[0].coverage.statistics, true);
  assert.equal(leagues[0].seasons[0].coverage.lineups, false);
  assert.equal(leagues[0].seasons[0].coverage.standings, true);
});

test("normalizes known live statuses and leaves unknown ones unclassified", () => {
  assert.equal(classifyFootballStatus("HT"), "halftime");
  assert.equal(classifyFootballStatus("FT"), "finished");
  assert.equal(classifyFootballStatus("CANC"), "cancelled");
  assert.equal(classifyFootballStatus("XYZ"), "unknown");
});
