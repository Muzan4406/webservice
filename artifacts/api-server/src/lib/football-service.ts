import { and, asc, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import {
  db,
  isDatabaseConfigured,
  footballApiErrorsTable,
  footballApiUsageTable,
  footballDataCacheTable,
  footballFavoritesTable,
  footballNotifiedEventsTable,
  footballUserPreferencesTable,
  footballProviderSettingsTable,
  footballSyncFixturesTable,
  notificationsTable,
  usersTable,
} from "@workspace/db";
import { FootballProviderError, requestApiFootball } from "./football-provider.js";
import {
  getConfiguredFootballDailyBudget,
  getFootballLiveRefreshSeconds,
  reserveFootballQuotaToken,
} from "./football-quota.js";
import { findMatchInFixtureListCache, getEffectiveFootballCacheExpiry } from "./football-match-cache.js";
import {
  normalizeEvents,
  normalizeLeagues,
  normalizeLineups,
  normalizeMatch,
  normalizeMatches,
  normalizeStandings,
  normalizeStatistics,
  type FootballEvent,
  type FootballLeague,
  type FootballLineup,
  type FootballMatch,
  type FootballStanding,
  type FootballStatistic,
} from "./football-normalize.js";
import { findMatchInFixtureListCache } from "./football-match-cache.js";
import { logger } from "./logger.js";

export type FootballView = "live" | "today" | "yesterday" | "tomorrow" | "calendar";
export type FootballEnvelope<T> = { data: T; updatedAt: string; isStale: boolean };

type CachedResult<T> = { data: T; updatedAt: string; isStale: boolean };
type ProviderEnvelope = { response?: unknown; requests?: { current?: number; limit_day?: number }; errors?: unknown };
type Settings = typeof footballProviderSettingsTable.$inferSelect;

const inFlight = new Map<string, Promise<CachedResult<unknown>>>();
const recentRequests: number[] = [];
let lastCacheCleanupAt = 0;

// Curated fallback for a fresh installation. Admin-selected competitions
// replace this list once configured.
export const DEFAULT_FEATURED_LEAGUE_IDS = [
  1, 2, 3, 4, 6, 11, 12, 13, 20,
  39, 40, 61, 62, 71, 72, 78, 79, 88, 89,
  94, 95, 135, 136, 140, 141, 144, 145, 253, 848,
] as const;

function getFeaturedLeagueIds(settings: Settings): Set<number> {
  return new Set(settings.featuredLeagueIds.length ? settings.featuredLeagueIds : DEFAULT_FEATURED_LEAGUE_IDS);
}

export class FootballServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "FootballServiceError";
  }
}

function cleanString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : null;
}

function buildCacheKey(path: string, params: Record<string, string | number | undefined>): string {
  const normalized = Object.fromEntries(
    Object.entries(params)
      .filter((entry): entry is [string, string | number] => entry[1] !== undefined && entry[1] !== "")
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  return `${path}?${JSON.stringify(normalized)}`;
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

function nextUtcDayStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

function nextProviderQuotaWindow(now = new Date()): Date {
  return new Date(now.getTime() + 24 * 60 * 60 * 1000);
}

function dateInTimezone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function minuteBudgetAvailable(limit: number): boolean {
  const now = Date.now();
  while (recentRequests.length && recentRequests[0] < now - 60_000) recentRequests.shift();
  if (recentRequests.length >= limit) return false;
  recentRequests.push(now);
  return true;
}

async function ensureSettings() {
  if (!isDatabaseConfigured) {
    throw new FootballServiceError(
      "La base de données du service football n’est pas configurée sur ce serveur.",
      503,
      "database_not_configured",
    );
  }
  const [current] = await db.select().from(footballProviderSettingsTable).where(eq(footballProviderSettingsTable.id, 1)).limit(1);
  if (current) return current;
  const [created] = await db.insert(footballProviderSettingsTable).values({ id: 1 }).returning();
  return created;
}

function configuredDailyBudget(settings: Settings): number {
  return getConfiguredFootballDailyBudget(settings.providerQuotaLimit, settings.requestLimitPerDay);
}

function liveTtlSeconds(settings: Settings): number {
  return getFootballLiveRefreshSeconds(
    configuredDailyBudget(settings),
    settings.liveRefreshSeconds,
  );
}

function mapError(error: unknown): FootballServiceError {
  if (error instanceof FootballServiceError) return error;
  if (error instanceof FootballProviderError) return new FootballServiceError(error.message, error.statusCode, error.code);
  return new FootballServiceError("Impossible de charger les scores pour le moment.", 502, "provider_error");
}

async function recordUsage(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  route: string,
  statusCode: number,
  quotaCurrent: number | null,
  quotaLimit: number | null,
  error: boolean,
) {
  const day = utcDay();
  await tx.insert(footballApiUsageTable).values({
    day,
    route,
    requestCount: 1,
    errorCount: error ? 1 : 0,
    providerQuotaCurrent: quotaCurrent,
    providerQuotaLimit: quotaLimit,
    lastStatusCode: statusCode,
    lastRequestAt: new Date(),
  }).onConflictDoUpdate({
    target: [footballApiUsageTable.day, footballApiUsageTable.route],
    set: {
      requestCount: sql`${footballApiUsageTable.requestCount} + 1`,
      errorCount: sql`${footballApiUsageTable.errorCount} + ${error ? 1 : 0}`,
      providerQuotaCurrent: quotaCurrent,
      providerQuotaLimit: quotaLimit,
      lastStatusCode: statusCode,
      lastRequestAt: new Date(),
    },
  });
}

async function reserveRequestSlot(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  route: string,
  settings: Settings,
): Promise<{ allowed: true } | { allowed: false; error: FootballServiceError }> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('football-api-daily-budget')::bigint)`);
  const [latestSettings] = await tx.select().from(footballProviderSettingsTable)
    .where(eq(footballProviderSettingsTable.id, 1)).limit(1);
  const currentSettings = latestSettings ?? settings;
  const now = new Date();
  if (currentSettings.providerQuotaBlockedUntil && currentSettings.providerQuotaBlockedUntil > now) {
    return {
      allowed: false,
      error: new FootballServiceError(
        "Le quota fournisseur est en pause jusqu’à son prochain renouvellement.",
        429,
        "provider_quota_paused",
      ),
    };
  }
  if (currentSettings.providerNextRequestAt && currentSettings.providerNextRequestAt > now) {
    return {
      allowed: false,
      error: new FootballServiceError(
        "La prochaine requête football sera autorisée à l’heure prévue.",
        429,
        "local_request_pacing",
      ),
    };
  }
  const [usage] = await tx.select({
    requests: sql<number>`coalesce(sum(${footballApiUsageTable.requestCount}), 0)`,
    providerQuotaCurrent: sql<number | null>`max(${footballApiUsageTable.providerQuotaCurrent})`,
  }).from(footballApiUsageTable).where(eq(footballApiUsageTable.day, utcDay()));
  const localRequests = Number(usage?.requests ?? 0);
  const providerUsage = Number(usage?.providerQuotaCurrent ?? 0);
  if (currentSettings.providerQuotaLimit && providerUsage >= currentSettings.providerQuotaLimit) {
    await tx.update(footballProviderSettingsTable).set({
      providerQuotaBlockedUntil: nextProviderQuotaWindow(now),
      providerNextRequestAt: null,
      providerQuotaTokens: 0,
      providerQuotaTokensUpdatedAt: now,
      updatedAt: new Date(),
    }).where(eq(footballProviderSettingsTable.id, 1));
    return {
      allowed: false,
      error: new FootballServiceError(
        "Le quota journalier API-Football est atteint. Les requêtes reprendront après la pause de 24 heures.",
        429,
        "provider_quota_paused",
      ),
    };
  }
  const providerRequestsUsedOutsideApp = Math.max(0, providerUsage - localRequests);
  const localBudget = Math.max(0, configuredDailyBudget(currentSettings) - providerRequestsUsedOutsideApp);
  if (localRequests >= localBudget) {
    await tx.update(footballProviderSettingsTable).set({
      providerQuotaBlockedUntil: nextUtcDayStart(),
      providerNextRequestAt: null,
      updatedAt: new Date(),
    }).where(eq(footballProviderSettingsTable.id, 1));
    return {
      allowed: false,
      error: new FootballServiceError(
        "Le budget journalier local est réparti sur toute la journée et sera renouvelé à minuit UTC.",
        429,
        "daily_budget_exhausted",
      ),
    };
  }
  const pacing = reserveFootballQuotaToken({
    tokens: Number(currentSettings.providerQuotaTokens ?? 0),
    updatedAt: currentSettings.providerQuotaTokensUpdatedAt,
  }, localBudget, now);
  await tx.update(footballProviderSettingsTable).set({
    providerQuotaTokens: pacing.tokens,
    providerQuotaTokensUpdatedAt: pacing.updatedAt,
    providerNextRequestAt: pacing.nextRequestAt,
    updatedAt: now,
  }).where(eq(footballProviderSettingsTable.id, 1));
  if (!pacing.allowed) {
    return {
      allowed: false,
      error: new FootballServiceError(
        "Le budget football est réparti sur 24 heures; les nouvelles données seront actualisées au prochain créneau.",
        429,
        "local_request_pacing",
      ),
    };
  }
  await recordUsage(tx, route, 0, null, null, false);
  return { allowed: true };
}

function providerStatus(payload: unknown) {
  const envelope = payload && typeof payload === "object" ? payload as ProviderEnvelope : {};
  const response = envelope.response && typeof envelope.response === "object"
    ? envelope.response as Record<string, unknown>
    : {};
  const requests = response.requests && typeof response.requests === "object"
    ? response.requests as Record<string, unknown>
    : {};
  const subscription = response.subscription && typeof response.subscription === "object"
    ? response.subscription as Record<string, unknown>
    : {};
  return {
    quotaCurrent: asInteger(requests.current),
    quotaLimit: asInteger(requests.limit_day),
    plan: cleanString(subscription.plan) || null,
  };
}

async function makeProviderRequest(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  path: string,
  params: Record<string, string | number | undefined>,
  settings: Settings,
): Promise<{ payload: unknown; quotaLimit: number | null } | { error: FootballServiceError }> {
  if (settings.providerQuotaBlockedUntil && settings.providerQuotaBlockedUntil > new Date()) {
    return { error: new FootballServiceError(
      "Le quota football est en pause jusqu’à son prochain renouvellement.",
      429,
      "provider_quota_paused",
    ) };
  }
  if (settings.providerNextRequestAt && settings.providerNextRequestAt > new Date()) {
    return { error: new FootballServiceError(
      "La prochaine requête football sera autorisée à l’heure prévue.",
      429,
      "local_request_pacing",
    ) };
  }
  if (!minuteBudgetAvailable(settings.requestLimitPerMinute)) {
    return { error: new FootballServiceError(
      "La limite de requêtes par minute est atteinte. Réessayez après quelques instants.",
      429,
      "local_rate_limit",
    ) };
  }
  if (!process.env.API_FOOTBALL_KEY) {
    return { error: new FootballServiceError("La clé API-Football n'est pas configurée sur ce serveur.", 503, "missing_api_key") };
  }
  const reservation = await reserveRequestSlot(tx, path, settings);
  if (!reservation.allowed) return { error: reservation.error };

  try {
    const result = await requestApiFootball<ProviderEnvelope>(path, params, {
      baseUrl: settings.baseUrl,
      requestLimitPerMinute: settings.requestLimitPerMinute,
    });
    const status = providerStatus(result.payload);
    const quotaCurrent = result.quotaCurrent ?? status.quotaCurrent;
    const quotaLimit = result.quotaLimit ?? status.quotaLimit;
    await tx.update(footballApiUsageTable).set({
      providerQuotaCurrent: quotaCurrent,
      providerQuotaLimit: quotaLimit,
      lastStatusCode: result.statusCode,
      lastRequestAt: new Date(),
    }).where(and(
      eq(footballApiUsageTable.day, utcDay()),
      eq(footballApiUsageTable.route, path),
    ));
    await tx.update(footballProviderSettingsTable).set({
      providerQuotaCurrent: quotaCurrent ?? settings.providerQuotaCurrent,
      providerQuotaLimit: quotaLimit ?? settings.providerQuotaLimit,
      providerQuotaBlockedUntil: null,
      providerNextRequestAt: null,
      lastSuccessAt: new Date(),
      lastError: null,
      lastErrorAt: null,
      lastProviderStatus: "connected",
      updatedAt: new Date(),
    }).where(eq(footballProviderSettingsTable.id, 1));
    return { payload: result.payload, quotaLimit };
  } catch (error) {
    const mapped = mapError(error);
    if (mapped.code !== "local_rate_limit" && mapped.code !== "daily_budget_exhausted") {
      await tx.update(footballApiUsageTable).set({
        errorCount: sql`${footballApiUsageTable.errorCount} + 1`,
        lastStatusCode: mapped.statusCode,
        lastRequestAt: new Date(),
      }).where(and(
        eq(footballApiUsageTable.day, utcDay()),
        eq(footballApiUsageTable.route, path),
      ));
      await tx.insert(footballApiErrorsTable).values({
        route: path,
        statusCode: mapped.statusCode,
        message: mapped.message.slice(0, 400),
      });
      await tx.update(footballProviderSettingsTable).set({
        lastError: mapped.message.slice(0, 400),
        lastErrorAt: new Date(),
        lastProviderStatus: mapped.code,
        ...(mapped.code === "provider_rate_limit" ? {
          providerQuotaCurrent: error instanceof FootballProviderError && error.quotaCurrent !== null
            ? error.quotaCurrent
            : settings.providerQuotaCurrent,
          providerQuotaLimit: error instanceof FootballProviderError && error.quotaLimit !== null
            ? error.quotaLimit
            : settings.providerQuotaLimit,
          // An ambiguous provider 429 is treated as daily exhaustion. This avoids rapid retries
          // while the provider's response omits the quota bucket or its reset timestamp.
          providerQuotaBlockedUntil: error instanceof FootballProviderError &&
            error.quotaCurrent !== null &&
            error.quotaLimit !== null &&
            error.quotaCurrent >= error.quotaLimit
          ? nextProviderQuotaWindow()
            : /daily|per day|for the day|limit_day/i.test(mapped.message) ||
              !/per minute|per-minute|minute limit|requests per minute|60 seconds/i.test(mapped.message)
              ? nextProviderQuotaWindow()
              : new Date(Date.now() + 60_000),
          providerNextRequestAt: null,
        } : {}),
        updatedAt: new Date(),
      }).where(eq(footballProviderSettingsTable.id, 1));
      logger.warn({ route: path, statusCode: mapped.statusCode, code: mapped.code }, "Football provider request failed");
    }
    return { error: mapped };
  }
}

async function fetchCached<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  category: string,
  ttlSeconds: number | ((payload: unknown, latestSettings: Settings) => number),
  allowWhenDisabled = false,
): Promise<CachedResult<T>> {
  const settings = await ensureSettings();
  if (!allowWhenDisabled && !settings.enabled) {
    throw new FootballServiceError(
      "Les scores en direct ne sont pas activés. Activez-les dans Administration > Configuration football.",
      503,
      "service_disabled",
    );
  }
  const key = buildCacheKey(path, params);
  const [existing] = await db.select().from(footballDataCacheTable).where(eq(footballDataCacheTable.cacheKey, key)).limit(1);
  const now = new Date();
  const effectiveExpiry = (entry: { payload: unknown; fetchedAt: Date; expiresAt: Date }) => {
    const ttl = typeof ttlSeconds === "number" ? ttlSeconds : ttlSeconds(entry.payload, settings);
    return getEffectiveFootballCacheExpiry(entry.fetchedAt, entry.expiresAt, ttl);
  };
  if (existing && effectiveExpiry(existing) > now) {
    return { data: existing.payload as T, updatedAt: existing.fetchedAt.toISOString(), isStale: false };
  }
  const providerDeferred = Boolean(
    settings.providerQuotaBlockedUntil && settings.providerQuotaBlockedUntil > now ||
    settings.providerNextRequestAt && settings.providerNextRequestAt > now,
  );
  if (existing && providerDeferred) {
    return { data: existing.payload as T, updatedAt: existing.fetchedAt.toISOString(), isStale: true };
  }

  const prior = inFlight.get(key);
  if (prior) return prior as Promise<CachedResult<T>>;

  const request = (async (): Promise<CachedResult<T>> => {
    try {
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${key})::bigint)`);
        const [fresh] = await tx.select().from(footballDataCacheTable)
          .where(and(eq(footballDataCacheTable.cacheKey, key), gt(footballDataCacheTable.expiresAt, new Date())))
          .limit(1);
        if (fresh && effectiveExpiry(fresh) > new Date()) {
          return { payload: fresh.payload as T, fetchedAt: fresh.fetchedAt, stale: false };
        }

        const request = await makeProviderRequest(tx, path, params, settings);
        if ("error" in request) return { error: request.error };
        const payload = request.payload as T;
        const latestSettings = request.quotaLimit === null
          ? settings
          : { ...settings, providerQuotaLimit: request.quotaLimit };
        const seconds = typeof ttlSeconds === "number" ? ttlSeconds : ttlSeconds(payload, latestSettings);
        const fetchedAt = new Date();
        const expiresAt = new Date(fetchedAt.getTime() + Math.max(1, seconds) * 1000);
        await tx.insert(footballDataCacheTable).values({
          cacheKey: key,
          category,
          payload,
          fetchedAt,
          expiresAt,
        }).onConflictDoUpdate({
          target: footballDataCacheTable.cacheKey,
          set: { category, payload, fetchedAt, expiresAt },
        });
        return { payload, fetchedAt, stale: false };
      });
      if ("error" in result) throw result.error;
      return { data: result.payload, updatedAt: result.fetchedAt.toISOString(), isStale: result.stale };
    } catch (error) {
      if (existing) {
        return { data: existing.payload as T, updatedAt: existing.fetchedAt.toISOString(), isStale: true };
      }
      throw mapError(error);
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, request as Promise<CachedResult<unknown>>);
  return request;
}

export async function getFootballMatches(view: FootballView, date?: string, includeAllLeagues = false) {
  const settings = await ensureSettings();
  const today = dateInTimezone(settings.timezone);
  const matchDate = view === "yesterday"
    ? shiftDate(today, -1)
    : view === "tomorrow"
      ? shiftDate(today, 1)
      : view === "calendar"
        ? date
        : today;
  if (view === "calendar" && (!matchDate || !/^\d{4}-\d{2}-\d{2}$/.test(matchDate))) {
    throw new FootballServiceError("La date sélectionnée est invalide.", 400, "invalid_date");
  }
  const path = "/fixtures";
  const params = view === "live"
    ? { live: "all", timezone: settings.timezone }
    : { date: matchDate, timezone: settings.timezone };
  const ttl = view === "live" || view === "today"
    ? (_payload: unknown, latestSettings: Settings) => liveTtlSeconds(latestSettings)
    : settings.upcomingCacheSeconds;
  const result = await fetchCached<ProviderEnvelope>(path, params, "fixtures", ttl);
  const featured = getFeaturedLeagueIds(settings);
  const matches = normalizeMatches(result.data)
    .filter((match) => includeAllLeagues || featured.has(match.league.id))
    .sort((a, b) => {
    const liveDelta = Number(b.status.category === "live") - Number(a.status.category === "live");
    const featuredDelta = Number(featured.has(b.league.id)) - Number(featured.has(a.league.id));
    return liveDelta || featuredDelta || (a.timestamp ?? 0) - (b.timestamp ?? 0);
  });
  return { data: matches, updatedAt: result.updatedAt, isStale: result.isStale };
}

function matchSpecificTtl(match: FootballMatch | undefined, settings: Settings): number {
  if (!match) return settings.upcomingCacheSeconds;
  if (match.status.category === "live" || match.status.category === "halftime") return liveTtlSeconds(settings);
  if (match.status.category === "finished") return settings.finishedCacheHours * 3600;
  return settings.upcomingCacheSeconds;
}

export async function getFootballMatch(fixtureId: number) {
  const settings = await ensureSettings();
  const now = new Date();
  const cacheKey = buildCacheKey("/fixtures", { id: fixtureId, timezone: settings.timezone });
  const [specificCache] = await db.select({
    payload: footballDataCacheTable.payload,
    fetchedAt: footballDataCacheTable.fetchedAt,
    expiresAt: footballDataCacheTable.expiresAt,
  }).from(footballDataCacheTable).where(eq(footballDataCacheTable.cacheKey, cacheKey)).limit(1);

  if (specificCache && specificCache.expiresAt > now) {
    const match = normalizeMatches(specificCache.payload)[0];
    const effectiveExpiry = match
      ? getEffectiveFootballCacheExpiry(specificCache.fetchedAt, specificCache.expiresAt, matchSpecificTtl(match, settings))
      : null;
    if (match && effectiveExpiry && effectiveExpiry > now) {
      return { data: match, updatedAt: specificCache.fetchedAt.toISOString(), isStale: false };
    }
  }

  const fixtureListCaches = await db.select({
    payload: footballDataCacheTable.payload,
    fetchedAt: footballDataCacheTable.fetchedAt,
    expiresAt: footballDataCacheTable.expiresAt,
  }).from(footballDataCacheTable)
    .where(eq(footballDataCacheTable.category, "fixtures"))
    .orderBy(desc(footballDataCacheTable.fetchedAt))
    .limit(100);
  const listCacheMatch = findMatchInFixtureListCache(fixtureListCaches, fixtureId, now, liveTtlSeconds(settings));
  if (listCacheMatch && !listCacheMatch.isStale) return listCacheMatch;

  try {
    const cached = await fetchCached<ProviderEnvelope>("/fixtures", { id: fixtureId, timezone: settings.timezone }, "fixture", (payload, latestSettings) => {
      const match = normalizeMatches(payload)[0];
      return matchSpecificTtl(match, latestSettings);
    });
    const match = normalizeMatches(cached.data)[0];
    if (match || !listCacheMatch) {
      return { data: match ?? null, updatedAt: cached.updatedAt, isStale: cached.isStale };
    }
    return { ...listCacheMatch, isStale: true };
  } catch (error) {
    if (listCacheMatch) return { ...listCacheMatch, isStale: true };
    throw error;
  }
}

async function getFixtureLiveState(fixtureId: number) {
  const result = await getFootballMatch(fixtureId);
  return result.data?.status.category === "live" || result.data?.status.category === "halftime";
}

export async function getFootballEvents(fixtureId: number) {
  const settings = await ensureSettings();
  const live = await getFixtureLiveState(fixtureId);
  const cached = await fetchCached<ProviderEnvelope>(
    "/fixtures/events",
    { fixture: fixtureId },
    "events",
    live ? (_payload, latestSettings) => liveTtlSeconds(latestSettings) : settings.finishedCacheHours * 3600,
  );
  return { data: normalizeEvents(cached.data), updatedAt: cached.updatedAt, isStale: cached.isStale };
}

export async function getFootballStatistics(fixtureId: number) {
  const settings = await ensureSettings();
  const match = await getFootballMatch(fixtureId);
  const live = match.data?.status.category === "live" || match.data?.status.category === "halftime";
  const cached = await fetchCached<ProviderEnvelope>(
    "/fixtures/statistics",
    { fixture: fixtureId },
    "statistics",
    live ? (_payload, latestSettings) => liveTtlSeconds(latestSettings) : settings.finishedCacheHours * 3600,
  );
  return {
    data: normalizeStatistics(cached.data, match.data?.home.id),
    updatedAt: cached.updatedAt,
    isStale: cached.isStale,
  };
}

export async function getFootballLineups(fixtureId: number) {
  const settings = await ensureSettings();
  const live = await getFixtureLiveState(fixtureId);
  const cached = await fetchCached<ProviderEnvelope>(
    "/fixtures/lineups",
    { fixture: fixtureId },
    "lineups",
    live ? (_payload, latestSettings) => Math.max(60, liveTtlSeconds(latestSettings)) : settings.finishedCacheHours * 3600,
  );
  return { data: normalizeLineups(cached.data), updatedAt: cached.updatedAt, isStale: cached.isStale };
}

export async function getFootballStandings(leagueId: number, season: number) {
  const settings = await ensureSettings();
  const cached = await fetchCached<ProviderEnvelope>(
    "/standings",
    { league: leagueId, season },
    "standings",
    settings.finishedCacheHours * 3600,
  );
  return { data: normalizeStandings(cached.data), updatedAt: cached.updatedAt, isStale: cached.isStale };
}

export async function getFootballLeagues(allowWhenDisabled = false) {
  const settings = await ensureSettings();
  const cached = await fetchCached<ProviderEnvelope>(
    "/leagues",
    { current: "true" },
    "leagues",
    12 * 3600,
    allowWhenDisabled,
  );
  const leagues = normalizeLeagues(cached.data);
  const featured = getFeaturedLeagueIds(settings);
  const visibleLeagues = allowWhenDisabled ? leagues : leagues.filter((league) => featured.has(league.id));
  visibleLeagues.sort((a, b) => Number(featured.has(b.id)) - Number(featured.has(a.id)) || a.name.localeCompare(b.name));
  return { data: visibleLeagues, updatedAt: cached.updatedAt, isStale: cached.isStale };
}

export async function checkFootballProvider() {
  const settings = await ensureSettings();
  try {
    const result = await fetchCached<ProviderEnvelope>("/status", {}, "provider-status", 0, true);
    if (result.isStale) {
      throw new FootballServiceError(
        "La vérification du fournisseur a été différée par la répartition du quota.",
        429,
        "provider_check_paced",
      );
    }
    const status = providerStatus(result.data);
    const quotaCurrent = status.quotaCurrent ?? settings.providerQuotaCurrent;
    const quotaLimit = status.quotaLimit ?? settings.providerQuotaLimit;
    const quotaBlocked = quotaCurrent !== null && quotaLimit !== null && quotaCurrent >= quotaLimit;
    await db.update(footballProviderSettingsTable).set({
      lastProviderCheckAt: new Date(),
      lastProviderStatus: "connected",
      providerQuotaCurrent: quotaCurrent,
      providerQuotaLimit: quotaLimit,
      providerQuotaBlockedUntil: quotaBlocked ? nextProviderQuotaWindow() : null,
      providerNextRequestAt: null,
      lastSuccessAt: new Date(),
      lastError: null,
      lastErrorAt: null,
      updatedAt: new Date(),
    }).where(eq(footballProviderSettingsTable.id, 1));
    return {
      connected: true,
      enabled: settings.enabled,
      keyConfigured: Boolean(process.env.API_FOOTBALL_KEY),
      baseUrl: settings.baseUrl,
      plan: status.plan,
      quotaCurrent,
      quotaLimit,
      lastCheckedAt: new Date().toISOString(),
    };
  } catch (error) {
    const mapped = mapError(error);
    if (!["provider_check_paced", "local_request_pacing", "daily_budget_exhausted", "provider_quota_paused"].includes(mapped.code)) {
      await db.update(footballProviderSettingsTable).set({
        lastProviderCheckAt: new Date(),
        lastProviderStatus: mapped.code,
        lastError: mapped.message.slice(0, 400),
        lastErrorAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(footballProviderSettingsTable.id, 1));
    }
    return {
      connected: false,
      enabled: settings.enabled,
      keyConfigured: Boolean(process.env.API_FOOTBALL_KEY),
      baseUrl: settings.baseUrl,
      plan: null,
      quotaCurrent: settings.providerQuotaCurrent,
      quotaLimit: settings.providerQuotaLimit,
      lastCheckedAt: new Date().toISOString(),
      error: mapped.message,
      errorCode: mapped.code,
    };
  }
}

export async function checkFootballProviderIfDue() {
  const settings = await ensureSettings();
  if (!settings.enabled || !process.env.API_FOOTBALL_KEY) return null;
  if (settings.providerQuotaBlockedUntil && settings.providerQuotaBlockedUntil > new Date()) return null;
  if (settings.providerNextRequestAt && settings.providerNextRequestAt > new Date()) return null;
  const lastCheckedAt = settings.lastProviderCheckAt?.getTime() ?? 0;
  if (lastCheckedAt && Date.now() - lastCheckedAt < 24 * 60 * 60 * 1000) return null;
  return checkFootballProvider();
}

export async function getFootballAdminSnapshot() {
  const settings = await ensureSettings();
  const day = utcDay();
  const [usage, errors, cacheCount] = await Promise.all([
    db.select({
      requestCount: sql<number>`coalesce(sum(${footballApiUsageTable.requestCount}), 0)`,
      errorCount: sql<number>`coalesce(sum(${footballApiUsageTable.errorCount}), 0)`,
    }).from(footballApiUsageTable).where(eq(footballApiUsageTable.day, day)),
    db.select({
      id: footballApiErrorsTable.id,
      route: footballApiErrorsTable.route,
      statusCode: footballApiErrorsTable.statusCode,
      message: footballApiErrorsTable.message,
      createdAt: footballApiErrorsTable.createdAt,
    }).from(footballApiErrorsTable).orderBy(desc(footballApiErrorsTable.createdAt)).limit(20),
    db.$count(footballDataCacheTable),
  ]);
  return {
    enabled: settings.enabled,
    provider: settings.provider,
    baseUrl: settings.baseUrl,
    timezone: settings.timezone,
    liveRefreshSeconds: settings.liveRefreshSeconds,
    effectiveLiveRefreshSeconds: liveTtlSeconds(settings),
    upcomingCacheSeconds: settings.upcomingCacheSeconds,
    finishedCacheHours: settings.finishedCacheHours,
    requestLimitPerMinute: settings.requestLimitPerMinute,
    requestLimitPerDay: settings.requestLimitPerDay,
    maxEventFixturesPerCycle: settings.maxEventFixturesPerCycle,
    featuredLeagueIds: [...getFeaturedLeagueIds(settings)],
    keyConfigured: Boolean(process.env.API_FOOTBALL_KEY),
    lastProviderCheckAt: settings.lastProviderCheckAt,
    lastProviderStatus: settings.lastProviderStatus,
    providerQuotaCurrent: settings.providerQuotaCurrent,
    providerQuotaLimit: settings.providerQuotaLimit,
    providerQuotaBlockedUntil: settings.providerQuotaBlockedUntil,
    providerNextRequestAt: settings.providerNextRequestAt,
    lastSuccessAt: settings.lastSuccessAt,
    lastError: settings.lastError,
    lastErrorAt: settings.lastErrorAt,
    requestsToday: Number(usage[0]?.requestCount ?? 0),
    errorsToday: Number(usage[0]?.errorCount ?? 0),
    dailyBudget: configuredDailyBudget(settings),
    cacheEntries: cacheCount,
    errors,
  };
}

export async function updateFootballSettings(patch: Partial<{
  enabled: boolean;
  baseUrl: string;
  timezone: string;
  liveRefreshSeconds: number;
  upcomingCacheSeconds: number;
  finishedCacheHours: number;
  requestLimitPerMinute: number;
  requestLimitPerDay: number;
  maxEventFixturesPerCycle: number;
  featuredLeagueIds: number[];
}>) {
  const settings = await ensureSettings();
  const baseUrl = patch.baseUrl ?? settings.baseUrl;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(baseUrl);
  } catch {
    throw new FootballServiceError("L'URL de l'API est invalide.", 400, "invalid_base_url");
  }
  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname !== "v3.football.api-sports.io" ||
    parsedUrl.port ||
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.search ||
    parsedUrl.hash ||
    !["", "/"].includes(parsedUrl.pathname)
  ) {
    throw new FootballServiceError("Seul l'hôte HTTPS officiel API-Football est autorisé pour ce fournisseur.", 400, "invalid_base_url");
  }
  const timeZone = patch.timezone ?? settings.timezone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
  } catch {
    throw new FootballServiceError("Le fuseau horaire est invalide.", 400, "invalid_timezone");
  }
  const ids = patch.featuredLeagueIds ?? settings.featuredLeagueIds;
  if (!Array.isArray(ids) || ids.some((id) => !Number.isInteger(id) || id <= 0) || ids.length > 100) {
    throw new FootballServiceError("La liste des compétitions mises en avant est invalide.", 400, "invalid_featured_leagues");
  }

  const update = {
    ...patch,
    baseUrl: parsedUrl.origin,
    timezone: timeZone,
    updatedAt: new Date(),
  };
  await db.update(footballProviderSettingsTable).set(update).where(eq(footballProviderSettingsTable.id, 1));
  return getFootballAdminSnapshot();
}

export async function getFootballUserFavorites(userId: number) {
  const rows = await db.select({
    id: footballFavoritesTable.id,
    type: footballFavoritesTable.entityType,
    entityId: footballFavoritesTable.entityId,
    displayName: footballFavoritesTable.displayName,
    country: footballFavoritesTable.country,
    createdAt: footballFavoritesTable.createdAt,
  }).from(footballFavoritesTable)
    .where(eq(footballFavoritesTable.userId, userId))
    .orderBy(asc(footballFavoritesTable.entityType), asc(footballFavoritesTable.displayName));
  const [preferences] = await db.select({
    pushNotificationsEnabled: footballUserPreferencesTable.pushNotificationsEnabled,
  }).from(footballUserPreferencesTable)
    .where(eq(footballUserPreferencesTable.userId, userId)).limit(1);
  return { favorites: rows, notificationsEnabled: preferences?.pushNotificationsEnabled ?? false };
}

export async function updateFootballNotificationPreference(userId: number, enabled: boolean) {
  const [preference] = await db.insert(footballUserPreferencesTable).values({
    userId,
    pushNotificationsEnabled: enabled,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: footballUserPreferencesTable.userId,
    set: { pushNotificationsEnabled: enabled, updatedAt: new Date() },
  }).returning({ notificationsEnabled: footballUserPreferencesTable.pushNotificationsEnabled });
  return preference;
}

export async function saveFootballFavorite(
  userId: number,
  value: { type: "team" | "league" | "fixture" | "hidden_league"; entityId: number; displayName: string; country?: string },
) {
  const [row] = await db.insert(footballFavoritesTable).values({
    userId,
    entityType: value.type,
    entityId: value.entityId,
    displayName: value.displayName.slice(0, 160),
    country: value.country?.slice(0, 100) ?? null,
  }).onConflictDoUpdate({
    target: [footballFavoritesTable.userId, footballFavoritesTable.entityType, footballFavoritesTable.entityId],
    set: {
      displayName: value.displayName.slice(0, 160),
      country: value.country?.slice(0, 100) ?? null,
    },
  }).returning({
    id: footballFavoritesTable.id,
    type: footballFavoritesTable.entityType,
    entityId: footballFavoritesTable.entityId,
    displayName: footballFavoritesTable.displayName,
    country: footballFavoritesTable.country,
    createdAt: footballFavoritesTable.createdAt,
  });
  return row;
}

export async function removeFootballFavorite(userId: number, type: string, entityId: number) {
  const [removed] = await db.delete(footballFavoritesTable).where(and(
    eq(footballFavoritesTable.userId, userId),
    eq(footballFavoritesTable.entityType, type),
    eq(footballFavoritesTable.entityId, entityId),
  )).returning({ id: footballFavoritesTable.id });
  return Boolean(removed);
}

export async function getFootballFavoriteMatches(matches: FootballMatch[]) {
  if (!matches.length) return [];
  const teamIds = [...new Set(matches.flatMap((match) => [match.home.id, match.away.id]))];
  const leagueIds = [...new Set(matches.map((match) => match.league.id))];
  const fixtureIds = matches.map((match) => match.id);
  const rows = await db.select({
    userId: footballFavoritesTable.userId,
    entityType: footballFavoritesTable.entityType,
    entityId: footballFavoritesTable.entityId,
  }).from(footballFavoritesTable).where(or(
    and(eq(footballFavoritesTable.entityType, "team"), inArray(footballFavoritesTable.entityId, teamIds)),
    and(eq(footballFavoritesTable.entityType, "league"), inArray(footballFavoritesTable.entityId, leagueIds)),
    and(eq(footballFavoritesTable.entityType, "fixture"), inArray(footballFavoritesTable.entityId, fixtureIds)),
  ));
  return rows;
}

export async function cleanupFootballCacheAndErrors() {
  const now = Date.now();
  if (now - lastCacheCleanupAt < 24 * 60 * 60 * 1000) return;
  lastCacheCleanupAt = now;
  const olderThan = new Date(now - 2 * 24 * 60 * 60 * 1000);
  const notifiedRetention = new Date(now - 90 * 24 * 60 * 60 * 1000);
  await Promise.all([
    db.delete(footballDataCacheTable).where(sql`${footballDataCacheTable.expiresAt} < ${olderThan}`),
    db.delete(footballApiErrorsTable).where(sql`${footballApiErrorsTable.createdAt} < ${olderThan}`),
    db.delete(footballSyncFixturesTable).where(sql`${footballSyncFixturesTable.updatedAt} < ${olderThan}`),
    db.delete(footballNotifiedEventsTable).where(sql`${footballNotifiedEventsTable.createdAt} < ${notifiedRetention}`),
  ]);
}

export async function refreshLiveFixtures() {
  const settings = await ensureSettings();
  if (!settings.enabled || !process.env.API_FOOTBALL_KEY) return null;
  const result = await getFootballMatches("live");
  await cleanupFootballCacheAndErrors();
  return result;
}

export async function getFootballLiveSyncSettings() {
  const settings = await ensureSettings();
  return {
    enabled: settings.enabled,
    intervalSeconds: liveTtlSeconds(settings),
    maxEventFixturesPerCycle: settings.maxEventFixturesPerCycle,
    providerQuotaBlockedUntil: settings.providerQuotaBlockedUntil,
    providerNextRequestAt: settings.providerNextRequestAt,
  };
}

export async function getFavoriteLiveFixtures(limit: number, currentMatches?: FootballMatch[]) {
  const matches = (currentMatches ?? (await getFootballMatches("live")).data).filter((match) =>
    match.status.category === "live" || match.status.category === "halftime",
  );
  const favorites = await getFootballFavoriteMatches(matches);
  const candidateIds = new Set(favorites.map((favorite) => {
    if (favorite.entityType === "fixture") return favorite.entityId;
    const match = matches.find((candidate) =>
      favorite.entityType === "team"
        ? candidate.home.id === favorite.entityId || candidate.away.id === favorite.entityId
        : candidate.league.id === favorite.entityId,
    );
    return match?.id;
  }).filter((id): id is number => typeof id === "number"));
  const candidates = matches.filter((match) => candidateIds.has(match.id)).slice(0, Math.max(0, limit));
  return { matches: candidates, favorites };
}

export async function storeLiveFixtureSnapshot(match: FootballMatch) {
  await db.insert(footballSyncFixturesTable).values({
    fixtureId: match.id,
    payload: match as unknown as Record<string, unknown>,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: footballSyncFixturesTable.fixtureId,
    set: {
      payload: match as unknown as Record<string, unknown>,
      updatedAt: new Date(),
    },
  });
}

export async function getLiveFixtureSnapshot(fixtureId: number) {
  const [row] = await db.select().from(footballSyncFixturesTable)
    .where(eq(footballSyncFixturesTable.fixtureId, fixtureId)).limit(1);
  return row?.payload as unknown as FootballMatch | undefined;
}

export async function sendFootballNotificationOnce(
  userId: number,
  dedupeKey: string,
  fixtureId: number,
  eventType: string,
  title: string,
  message: string,
) {
  const [row] = await db.insert(footballNotifiedEventsTable).values({
    userId,
    dedupeKey,
    fixtureId,
    eventType,
  }).onConflictDoNothing({
    target: [footballNotifiedEventsTable.userId, footballNotifiedEventsTable.dedupeKey],
  }).returning({ id: footballNotifiedEventsTable.id });
  if (!row) return false;
  await db.insert(notificationsTable).values({
    userId,
    title,
    message,
    isRead: false,
  });
  return true;
}

export async function recordFootballNotificationEvent(
  userId: number,
  eventKey: string,
  fixtureId: number,
  eventType: string,
) {
  const [row] = await db.insert(footballNotifiedEventsTable).values({
    userId,
    dedupeKey: eventKey,
    fixtureId,
    eventType,
  }).onConflictDoNothing({
    target: [footballNotifiedEventsTable.userId, footballNotifiedEventsTable.dedupeKey],
  }).returning({ id: footballNotifiedEventsTable.id });
  return Boolean(row);
}

export async function fetchFootballRedCardEvents(fixtureId: number): Promise<FootballEvent[]> {
  const result = await getFootballEvents(fixtureId);
  return result.data.filter((event) => event.type.toLowerCase() === "card" && event.detail.toLowerCase().includes("red"));
}

export async function getFootballNotificationRecipients(match: FootballMatch) {
  const rows = await db.select({
    userId: footballFavoritesTable.userId,
    entityType: footballFavoritesTable.entityType,
    entityId: footballFavoritesTable.entityId,
  }).from(footballFavoritesTable)
    .innerJoin(footballUserPreferencesTable, eq(footballFavoritesTable.userId, footballUserPreferencesTable.userId))
    .where(and(
      eq(footballUserPreferencesTable.pushNotificationsEnabled, true),
      or(
        and(eq(footballFavoritesTable.entityType, "fixture"), eq(footballFavoritesTable.entityId, match.id)),
        and(eq(footballFavoritesTable.entityType, "league"), eq(footballFavoritesTable.entityId, match.league.id)),
        and(eq(footballFavoritesTable.entityType, "team"), inArray(footballFavoritesTable.entityId, [match.home.id, match.away.id])),
      ),
    ));
  return [...new Set(rows.map((row) => row.userId))];
}

export async function getFootballTeamName(teamId: number, match: FootballMatch) {
  return match.home.id === teamId ? match.home.name : match.away.name;
}

export async function getFootballPushTokens(userIds: number[]) {
  if (!userIds.length) return [];
  return db.select({ id: usersTable.id, pushToken: usersTable.pushToken })
    .from(usersTable)
    .where(inArray(usersTable.id, userIds));
}
