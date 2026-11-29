export type FootballProviderSettings = {
  baseUrl: string;
  requestLimitPerMinute: number;
};

export type ApiFootballResult<T> = {
  payload: T;
  statusCode: number;
  quotaCurrent: number | null;
  quotaLimit: number | null;
};

export class FootballProviderError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly quotaCurrent: number | null = null,
    public readonly quotaLimit: number | null = null,
  ) {
    super(message);
    this.name = "FootballProviderError";
  }
}

function readHeaderInt(headers: Headers, name: string): number | null {
  const value = headers.get(name);
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function readPayloadInt(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number.parseInt(value, 10) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function summarizeProviderError(value: unknown): string {
  if (typeof value === "string") return value.slice(0, 400);
  if (Array.isArray(value)) return value.map(String).join("; ").slice(0, 400);
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, message]) => `${key}: ${String(message)}`)
      .join("; ")
      .slice(0, 400);
  }
  return "Le fournisseur a refusé la requête.";
}

export async function requestApiFootball<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  settings: FootballProviderSettings,
): Promise<ApiFootballResult<T>> {
  return requestApiFootballWithKey<T>(process.env.API_FOOTBALL_KEY, path, params, settings);
}

export async function requestApiFootballWithKey<T>(
  apiKey: string | undefined,
  path: string,
  params: Record<string, string | number | undefined>,
  settings: FootballProviderSettings,
  fetchImplementation: typeof fetch = fetch,
): Promise<ApiFootballResult<T>> {
  if (!apiKey) {
    throw new FootballProviderError(
      "La clé API-Football n'est pas configurée sur ce serveur.",
      503,
      "missing_api_key",
    );
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(settings.baseUrl);
  } catch {
    throw new FootballProviderError("L'URL du fournisseur est invalide.", 503, "invalid_base_url");
  }
  if (
    baseUrl.protocol !== "https:" ||
    baseUrl.hostname !== "v3.football.api-sports.io" ||
    baseUrl.port ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.search ||
    baseUrl.hash ||
    !["", "/"].includes(baseUrl.pathname)
  ) {
    throw new FootballProviderError(
      "L'URL configurée n'est pas un hôte API-Football autorisé.",
      503,
      "invalid_base_url",
    );
  }
  const url = new URL(path.replace(/^\/+/, ""), `${baseUrl.origin}/`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }

  let response: Response;
  try {
    response = await fetchImplementation(url, {
      method: "GET",
      headers: {
        accept: "application/json",
        "x-apisports-key": apiKey,
      },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Le fournisseur de scores n'a pas répondu à temps."
      : "Impossible de joindre le fournisseur de scores.";
    throw new FootballProviderError(message, 502, "provider_unreachable");
  }

  let quotaCurrent = readHeaderInt(response.headers, "x-ratelimit-requests-current");
  let quotaLimit = readHeaderInt(response.headers, "x-ratelimit-requests-limit");
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    const rateLimited = response.status === 429;
    throw new FootballProviderError(
      "Le fournisseur a renvoyé une réponse illisible.",
      response.status || 502,
      rateLimited ? "provider_rate_limit" : "invalid_provider_response",
      quotaCurrent,
      quotaLimit,
    );
  }

  const envelope = body && typeof body === "object"
    ? body as { errors?: unknown; response?: unknown; requests?: unknown }
    : {};
  const requests = envelope.requests && typeof envelope.requests === "object"
    ? envelope.requests as Record<string, unknown>
    : {};
  quotaCurrent = quotaCurrent ?? readPayloadInt(requests.current);
  quotaLimit = quotaLimit ?? readPayloadInt(requests.limit_day);
  const providerErrors = envelope.errors;
  const hasProviderErrors = providerErrors && (
    (Array.isArray(providerErrors) && providerErrors.length > 0) ||
    (typeof providerErrors === "object" && Object.keys(providerErrors).length > 0) ||
    (typeof providerErrors === "string" && providerErrors.length > 0)
  );

  if (!response.ok || hasProviderErrors) {
    const message = summarizeProviderError(providerErrors || `HTTP ${response.status}`).replaceAll(apiKey, "[redacted]");
    const normalizedError = message.toLowerCase();
    const invalidKey = response.status === 401 || response.status === 403 ||
      normalizedError.includes("application key") ||
      normalizedError.includes("api key") ||
      normalizedError.includes("token");
    const rateLimited = response.status === 429 ||
      normalizedError.includes("rate limit") ||
      normalizedError.includes("too many request") ||
      normalizedError.includes("request limit") ||
      normalizedError.includes("quota") ||
      normalizedError.includes("limit reached");
    const code = invalidKey
      ? "invalid_api_key_or_access"
      : rateLimited
        ? "provider_rate_limit"
        : "provider_error";
    const statusCode = invalidKey ? 401 : rateLimited ? 429 : response.status || 502;
    throw new FootballProviderError(message, statusCode, code, quotaCurrent, quotaLimit);
  }

  return {
    payload: body as T,
    statusCode: response.status,
    quotaCurrent,
    quotaLimit,
  };
}
