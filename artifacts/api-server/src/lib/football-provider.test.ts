import assert from "node:assert/strict";
import test from "node:test";
import { FootballProviderError, requestApiFootballWithKey } from "./football-provider";

const settings = {
  baseUrl: "https://v3.football.api-sports.io",
  requestLimitPerMinute: 10,
};

test("sends the API-Football key only to the configured HTTPS provider", async () => {
  let capturedUrl: URL | undefined;
  let capturedKey: string | null = null;
  const fetchMock: typeof fetch = async (input, init) => {
    capturedUrl = new URL(String(input));
    capturedKey = new Headers(init?.headers).get("x-apisports-key");
    return new Response(JSON.stringify({ response: [{ id: 1 }], errors: {}, results: 1 }), {
      status: 200,
      headers: { "x-ratelimit-requests-current": "7", "x-ratelimit-requests-limit": "100" },
    });
  };

  const result = await requestApiFootballWithKey("test-key-not-real", "/fixtures", {
    date: "2026-11-29",
    timezone: "Africa/Lome",
  }, settings, fetchMock);

  assert.equal(capturedUrl?.origin, settings.baseUrl);
  assert.equal(capturedUrl?.searchParams.get("date"), "2026-11-29");
  assert.equal(capturedUrl?.searchParams.get("timezone"), "Africa/Lome");
  assert.equal(capturedKey, "test-key-not-real");
  assert.deepEqual(result.payload, { response: [{ id: 1 }], errors: {}, results: 1 });
  assert.equal(result.quotaCurrent, 7);
  assert.equal(result.quotaLimit, 100);
});

test("rejects API-Football keys reported invalid inside an HTTP 200 response", async () => {
  const fetchMock: typeof fetch = async () => new Response(JSON.stringify({
    response: [],
    errors: { token: "Invalid application key" },
  }), { status: 200 });

  await assert.rejects(
    requestApiFootballWithKey("test-key-not-real", "/status", {}, settings, fetchMock),
    (error: unknown) => error instanceof FootballProviderError &&
      error.code === "invalid_api_key_or_access" &&
      error.statusCode === 401,
  );
});

test("stops before network access when the key is missing and classifies rate limits", async () => {
  let requestCount = 0;
  const fetchMock: typeof fetch = async () => {
    requestCount += 1;
    return new Response(JSON.stringify({ errors: { requests: "Rate limit reached" } }), {
      status: 429,
      headers: {
        "x-ratelimit-requests-current": "100",
        "x-ratelimit-requests-limit": "100",
      },
    });
  };

  await assert.rejects(
    requestApiFootballWithKey(undefined, "/fixtures", {}, settings, fetchMock),
    (error: unknown) => error instanceof FootballProviderError && error.code === "missing_api_key",
  );
  await assert.rejects(
    requestApiFootballWithKey("test-key-not-real", "/fixtures", {}, settings, fetchMock),
    (error: unknown) => error instanceof FootballProviderError &&
      error.code === "provider_rate_limit" &&
      error.statusCode === 429 &&
      error.quotaCurrent === 100 &&
      error.quotaLimit === 100,
  );
  assert.equal(requestCount, 1);
});

test("preserves daily quota values returned in a rate-limit error body", async () => {
  const fetchMock: typeof fetch = async () => new Response(JSON.stringify({
    errors: { requests: "Daily request limit reached" },
    requests: { current: 80, limit_day: 80 },
  }), { status: 429 });

  await assert.rejects(
    requestApiFootballWithKey("test-key-not-real", "/fixtures", {}, settings, fetchMock),
    (error: unknown) => error instanceof FootballProviderError &&
      error.code === "provider_rate_limit" &&
      error.quotaCurrent === 80 &&
      error.quotaLimit === 80,
  );
});

test("rejects alternate hosts and URLs containing credentials before sending a request", async () => {
  let requestCount = 0;
  const fetchMock: typeof fetch = async () => {
    requestCount += 1;
    return new Response("{}", { status: 200 });
  };

  await assert.rejects(
    requestApiFootballWithKey("test-key-not-real", "/fixtures", {}, {
      ...settings,
      baseUrl: "https://attacker.example",
    }, fetchMock),
    (error: unknown) => error instanceof FootballProviderError && error.code === "invalid_base_url",
  );
  await assert.rejects(
    requestApiFootballWithKey("test-key-not-real", "/fixtures", {}, {
      ...settings,
      baseUrl: "https://user:pass@v3.football.api-sports.io",
    }, fetchMock),
    (error: unknown) => error instanceof FootballProviderError && error.code === "invalid_base_url",
  );
  assert.equal(requestCount, 0);
});
