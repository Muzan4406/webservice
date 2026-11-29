import assert from "node:assert/strict";
import test from "node:test";
import {
  FootballStreamError,
  normalizeFootballBroadcastHostname,
  validateFootballBroadcastUrl,
} from "./football-stream-service";

test("normalizes only public DNS hostnames for the broadcast allowlist", () => {
  assert.equal(normalizeFootballBroadcastHostname("  PLAYER.Example.com. "), "player.example.com");
  assert.throws(() => normalizeFootballBroadcastHostname("https://player.example.com"), FootballStreamError);
  assert.throws(() => normalizeFootballBroadcastHostname("127.0.0.1"), FootballStreamError);
  assert.throws(() => normalizeFootballBroadcastHostname("media.localhost"), FootballStreamError);
});

test("accepts HTTPS broadcast URLs only on the exact approved hostname", () => {
  const allowedHosts = new Set(["player.example.com"]);
  assert.equal(
    validateFootballBroadcastUrl("https://player.example.com/embed/fixture?id=24", allowedHosts).hostname,
    "player.example.com",
  );
  assert.throws(
    () => validateFootballBroadcastUrl("http://player.example.com/embed", allowedHosts),
    FootballStreamError,
  );
  assert.throws(
    () => validateFootballBroadcastUrl("https://user:pass@player.example.com/embed", allowedHosts),
    FootballStreamError,
  );
  assert.throws(
    () => validateFootballBroadcastUrl("https://sub.player.example.com/embed", allowedHosts),
    FootballStreamError,
  );
});
