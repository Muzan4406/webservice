const UTC_DAY_MS = 24 * 60 * 60 * 1000;
export const FALLBACK_DAILY_BUDGET = 40;
const PROVIDER_SAFETY_FRACTION = 0.7;
const MAX_STARTUP_BURST = 5;

export type FootballQuotaBucketState = {
  tokens: number;
  updatedAt: Date | null;
};

export type FootballQuotaReservation = FootballQuotaBucketState & {
  allowed: boolean;
  nextRequestAt: Date | null;
};

export function getConfiguredFootballDailyBudget(providerLimit: number | null, requestedLimit: number): number {
  const safeProviderLimit = providerLimit && providerLimit > 0
    ? Math.max(1, Math.floor(providerLimit * PROVIDER_SAFETY_FRACTION))
    : FALLBACK_DAILY_BUDGET;
  const requested = requestedLimit > 0 ? requestedLimit : safeProviderLimit;
  return Math.max(1, Math.min(requested, safeProviderLimit));
}

function dayStartUtc(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

function startupBurst(dailyBudget: number): number {
  return Math.min(MAX_STARTUP_BURST, Math.max(1, Math.floor(dailyBudget * 0.1)));
}

export function reserveFootballQuotaToken(
  state: FootballQuotaBucketState,
  dailyBudget: number,
  now = new Date(),
): FootballQuotaReservation {
  const budget = Math.max(0, Math.floor(dailyBudget));
  if (budget === 0) return { allowed: false, tokens: 0, updatedAt: now, nextRequestAt: null };
  const burst = startupBurst(budget);
  const refillRatePerMs = Math.max(0, budget - burst) / UTC_DAY_MS;
  const elapsedMs = state.updatedAt ? Math.max(0, now.getTime() - state.updatedAt.getTime()) : 0;
  const availableTokens = Math.min(
    burst,
    Math.max(0, state.updatedAt ? state.tokens : burst) + elapsedMs * refillRatePerMs,
  );
  const updatedAt = now;

  if (availableTokens >= 1) {
    const tokens = availableTokens - 1;
    const delayMs = refillRatePerMs > 0 && tokens < 1
      ? Math.ceil((1 - tokens) / refillRatePerMs)
      : null;
    return {
      allowed: true,
      tokens,
      updatedAt,
      nextRequestAt: delayMs === null ? null : new Date(now.getTime() + delayMs),
    };
  }

  const delayMs = refillRatePerMs > 0
    ? Math.ceil((1 - availableTokens) / refillRatePerMs)
    : dayStartUtc(now) + UTC_DAY_MS - now.getTime();
  return {
    allowed: false,
    tokens: availableTokens,
    updatedAt,
    nextRequestAt: new Date(now.getTime() + Math.max(1, delayMs)),
  };
}

export function getFootballLiveRefreshSeconds(
  dailyBudget: number,
  maxEventFixturesPerCycle: number,
  requestedSeconds: number,
): number {
  if (dailyBudget <= 0) return Math.max(24 * 60 * 60, requestedSeconds);
  const requestsPerCycle = Math.min(dailyBudget, 2 + Math.max(0, Math.floor(maxEventFixturesPerCycle)) + 1);
  const shareSeconds = Math.ceil(UTC_DAY_MS / 1000 * requestsPerCycle / dailyBudget);
  return Math.max(requestedSeconds, shareSeconds);
}
