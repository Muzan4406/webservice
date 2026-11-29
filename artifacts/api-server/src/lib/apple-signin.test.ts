import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import { verifyAppleIdentityToken } from "./apple-signin.js";

const audience = "com.example.muzan";
const now = Math.floor(Date.now() / 1000);

function makeIdentityToken(overrides: Record<string, unknown> = {}) {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const kid = `test-${crypto.randomUUID()}`;
  const publicJwk = publicKey.export({ format: "jwk" });
  const header = Buffer.from(JSON.stringify({ alg: "ES256", kid, typ: "JWT" })).toString("base64url");
  const claims = Buffer.from(JSON.stringify({
    iss: "https://appleid.apple.com",
    aud: audience,
    exp: now + 300,
    iat: now,
    sub: "apple-user-123",
    email: "user@example.com",
    ...overrides,
  })).toString("base64url");
  const message = `${header}.${claims}`;
  const signature = sign("sha256", Buffer.from(message), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  const fetcher: typeof fetch = async () => new Response(JSON.stringify({
    keys: [{ ...publicJwk, kid, alg: "ES256", use: "sig" }],
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  return { identityToken: `${message}.${signature}`, fetcher };
}

test("verifies Apple identity token signature and claims", async () => {
  const { identityToken, fetcher } = makeIdentityToken();
  const claims = await verifyAppleIdentityToken(identityToken, audience, fetcher, now);
  assert.equal(claims.sub, "apple-user-123");
  assert.equal(claims.email, "user@example.com");
});

test("rejects an Apple identity token with the wrong audience", async () => {
  const { identityToken, fetcher } = makeIdentityToken();
  await assert.rejects(
    verifyAppleIdentityToken(identityToken, "another-service", fetcher, now),
    /audience is invalid/,
  );
});

test("rejects expired Apple identity tokens", async () => {
  const { identityToken, fetcher } = makeIdentityToken({ exp: now - 1 });
  await assert.rejects(
    verifyAppleIdentityToken(identityToken, audience, fetcher, now),
    /has expired/,
  );
});

test("rejects a tampered Apple identity token", async () => {
  const { identityToken, fetcher } = makeIdentityToken();
  const tampered = `${identityToken.slice(0, -1)}${identityToken.endsWith("A") ? "B" : "A"}`;
  await assert.rejects(
    verifyAppleIdentityToken(tampered, audience, fetcher, now),
    /signature is invalid/,
  );
});
