import { createPublicKey, verify as verifySignature } from "node:crypto";

const APPLE_ISSUER = "https://appleid.apple.com";
const APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";
const KEY_CACHE_TTL_MS = 60 * 60 * 1000;

type AppleJwk = {
  kid: string;
  kty: string;
  alg?: string;
  use?: string;
  crv?: string;
  x?: string;
  y?: string;
};

export type AppleIdentityClaims = {
  iss: string;
  aud: string | string[];
  exp: number;
  iat?: number;
  sub: string;
  email?: string;
};

let appleKeysCache: { keys: AppleJwk[]; expiresAt: number } | null = null;

async function loadAppleKeys(fetcher: typeof fetch): Promise<AppleJwk[]> {
  const response = await fetcher(APPLE_KEYS_URL, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`Apple signing keys request failed (${response.status})`);
  }
  const body = await response.json() as { keys?: AppleJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error("Apple signing keys response was empty");
  }
  appleKeysCache = {
    keys: body.keys,
    expiresAt: Date.now() + KEY_CACHE_TTL_MS,
  };
  return body.keys;
}

async function getAppleSigningKey(kid: string, fetcher: typeof fetch): Promise<AppleJwk> {
  let keys = appleKeysCache && appleKeysCache.expiresAt > Date.now()
    ? appleKeysCache.keys
    : await loadAppleKeys(fetcher);
  let key = keys.find((candidate) => candidate.kid === kid);
  if (!key) {
    // Apple rotates keys. Refresh once when an unfamiliar key ID appears.
    keys = await loadAppleKeys(fetcher);
    key = keys.find((candidate) => candidate.kid === kid);
  }
  if (!key || key.kty !== "EC" || key.crv !== "P-256" || (key.alg && key.alg !== "ES256")) {
    throw new Error("Apple signing key is not valid for ES256");
  }
  return key;
}

function decodeJsonSegment<T>(segment: string): T {
  try {
    return JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as T;
  } catch {
    throw new Error("Apple identity token is malformed");
  }
}

export async function verifyAppleIdentityToken(
  identityToken: string,
  audience: string,
  fetcher: typeof fetch = fetch,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<AppleIdentityClaims> {
  if (!audience.trim()) {
    throw new Error("Apple Services ID is not configured");
  }

  const segments = identityToken.split(".");
  if (segments.length !== 3 || segments.some((segment) => !segment)) {
    throw new Error("Apple identity token is malformed");
  }

  const header = decodeJsonSegment<{ alg?: string; kid?: string }>(segments[0]);
  if (header.alg !== "ES256" || !header.kid) {
    throw new Error("Apple identity token uses an unsupported signing key");
  }

  const jwk = await getAppleSigningKey(header.kid, fetcher);
  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  const signedContent = Buffer.from(`${segments[0]}.${segments[1]}`);
  const signature = Buffer.from(segments[2], "base64url");
  const validSignature = verifySignature(
    "sha256",
    signedContent,
    { key: publicKey, dsaEncoding: "ieee-p1363" },
    signature,
  );
  if (!validSignature) {
    throw new Error("Apple identity token signature is invalid");
  }

  const claims = decodeJsonSegment<AppleIdentityClaims>(segments[1]);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== APPLE_ISSUER) {
    throw new Error("Apple identity token issuer is invalid");
  }
  if (!audiences.includes(audience)) {
    throw new Error("Apple identity token audience is invalid");
  }
  if (!Number.isFinite(claims.exp) || claims.exp <= nowSeconds) {
    throw new Error("Apple identity token has expired");
  }
  if (claims.iat !== undefined && (!Number.isFinite(claims.iat) || claims.iat > nowSeconds + 300)) {
    throw new Error("Apple identity token issue time is invalid");
  }
  if (typeof claims.sub !== "string" || claims.sub.length < 1 || claims.sub.length > 255) {
    throw new Error("Apple identity token subject is invalid");
  }
  return claims;
}
