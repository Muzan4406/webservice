import { normalizeMatches, type FootballMatch } from "./football-normalize.js";

export type FixtureListCacheEntry = {
  payload: unknown;
  fetchedAt: Date;
  expiresAt: Date;
};

export type CachedFootballMatch = {
  data: FootballMatch;
  updatedAt: string;
  isStale: boolean;
};

export function getEffectiveFootballCacheExpiry(
  fetchedAt: Date,
  persistedExpiresAt: Date,
  ttlSeconds: number,
): Date {
  const recalculatedExpiry = fetchedAt.getTime() + Math.max(1, ttlSeconds) * 1000;
  return new Date(Math.min(persistedExpiresAt.getTime(), recalculatedExpiry));
}

export function findMatchInFixtureListCache(
  entries: FixtureListCacheEntry[],
  fixtureId: number,
  now = new Date(),
  maxAgeSeconds?: number,
): CachedFootballMatch | null {
  const newestFirst = [...entries].sort((a, b) => b.fetchedAt.getTime() - a.fetchedAt.getTime());

  for (const entry of newestFirst) {
    const match = normalizeMatches(entry.payload).find((candidate) => candidate.id === fixtureId);
    if (match) {
      const expiresAt = maxAgeSeconds === undefined
        ? entry.expiresAt
        : getEffectiveFootballCacheExpiry(entry.fetchedAt, entry.expiresAt, maxAgeSeconds);
      return {
        data: match,
        updatedAt: entry.fetchedAt.toISOString(),
        isStale: expiresAt <= now,
      };
    }
  }

  return null;
}
