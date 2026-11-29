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
  const apiKey = process.env.API_FOOTBALL_KEY;
  if (!apiKey) {
    throw new FootballProviderError(
      "La clé API-Football n'est pas configurée sur ce serveur.",
      503,
      "missing_api_key",
    );
  }

  let url: URL;
  try {
    url = new URL(`${path.replace(/^\/+/, "")}`, `${settings.baseUrl.replace(/\/+$/, "")}/`);
  } catch {
    throw new FootballProviderError("L'URL du fournisseur est invalide.", 503, "invalid_base_url");
  }
  if (url.protocol !== "https:" || url.hostname !== "v3.football.api-sports.io") {
    throw new FootballProviderError(
      "L'URL configurée n'est pas un hôte API-Football autorisé.",
      503,
      "invalid_base_url",
    );
  }
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }

  let response: Response;
  try {
    response = await fetch(url, {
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

  const quotaCurrent = readHeaderInt(response.headers, "x-ratelimit-requests-current");
  const quotaLimit = readHeaderInt(response.headers, "x-ratelimit-requests-limit");
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new FootballProviderError(
      "Le fournisseur a renvoyé une réponse illisible.",
      response.status || 502,
      "invalid_provider_response",
    );
  }

  const envelope = body && typeof body === "object"
    ? body as { errors?: unknown; response?: unknown }
    : {};
  const providerErrors = envelope.errors;
  const hasProviderErrors = providerErrors && (
    (Array.isArray(providerErrors) && providerErrors.length > 0) ||
    (typeof providerErrors === "object" && Object.keys(providerErrors).length > 0) ||
    (typeof providerErrors === "string" && providerErrors.length > 0)
  );

  if (!response.ok || hasProviderErrors) {
    const message = summarizeProviderError(providerErrors || `HTTP ${response.status}`);
    const code = response.status === 401 || response.status === 403
      ? "invalid_api_key_or_access"
      : response.status === 429
        ? "provider_rate_limit"
        : "provider_error";
    throw new FootballProviderError(message, response.status || 502, code);
  }

  return {
    payload: body as T,
    statusCode: response.status,
    quotaCurrent,
    quotaLimit,
  };
}
