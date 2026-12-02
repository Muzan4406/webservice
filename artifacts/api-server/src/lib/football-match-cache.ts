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

export function findMatchInFixtureListCache(
  entries: FixtureListCacheEntry[],
  fixtureId: number,
  now = new Date(),
): CachedFootballMatch | null {
  const newestFirst = [...entries].sort((a, b) => b.fetchedAt.getTime() - a.fetchedAt.getTime());

  for (const entry of newestFirst) {
    const match = normalizeMatches(entry.payload).find((candidate) => candidate.id === fixtureId);
    if (match) {
      return {
        data: match,
        updatedAt: entry.fetchedAt.toISOString(),
        isStale: entry.expiresAt <= now,
      };
    }
  }

  return null;
}
