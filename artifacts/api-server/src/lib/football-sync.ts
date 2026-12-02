import { logger } from "./logger.js";
import {
  fetchFootballRedCardEvents,
  getFavoriteLiveFixtures,
  getFootballLiveSyncSettings,
  getFootballMatches,
  checkFootballProviderIfDue,
  cleanupFootballCacheAndErrors,
  getFootballNotificationRecipients,
  getFootballPushTokens,
  getLiveFixtureSnapshot,
  sendFootballNotificationOnce,
  storeLiveFixtureSnapshot,
} from "./football-service.js";
import type { FootballMatch } from "./football-normalize.js";
import { sendPushNotification } from "./pushNotifications.js";

let timer: NodeJS.Timeout | undefined;
let running = false;
let lastRunAt = 0;
let lastWarningAt = 0;

function scoreLabel(match: FootballMatch): string {
  const home = match.goals.home;
  const away = match.goals.away;
  return home === null || away === null ? "score indisponible" : `${home}–${away}`;
}

async function notify(
  userId: number,
  match: FootballMatch,
  type: string,
  dedupe: string,
  title: string,
  message: string,
) {
  const created = await sendFootballNotificationOnce(userId, dedupe, match.id, type, title, message);
  if (!created) return;
  const users = await getFootballPushTokens([userId]);
  void sendPushNotification(users.map((user) => user.pushToken), {
    title,
    body: message,
    data: { type: "football_event", eventType: type, fixtureId: match.id, url: `/matches/${match.id}` },
  });
}

async function notifyForMatch(match: FootballMatch) {
  const previous = await getLiveFixtureSnapshot(match.id);
  await storeLiveFixtureSnapshot(match);
  if (!previous) return;

  const recipients = await getFootballNotificationRecipients(match);
  if (!recipients.length) return;

  const fixtureLabel = `${match.home.name} – ${match.away.name}`;
  const wasStarted = previous.status.category === "live" || previous.status.category === "halftime";
  const isStarted = match.status.category === "live" || match.status.category === "halftime";
  const beforeHome = previous.goals.home;
  const beforeAway = previous.goals.away;
  const afterHome = match.goals.home;
  const afterAway = match.goals.away;
  const homeScored = beforeHome !== null && afterHome !== null && afterHome > beforeHome;
  const awayScored = beforeAway !== null && afterAway !== null && afterAway > beforeAway;
  const matchKey = `fixture:${match.id}`;

  for (const userId of recipients) {
    if (!wasStarted && isStarted) {
      await notify(userId, match, "start", `${matchKey}:start`, "Coup d’envoi", `${fixtureLabel} a commencé.`);
    }
    if (homeScored || awayScored) {
      await notify(
        userId,
        match,
        "goal",
        `${matchKey}:goal:${afterHome}-${afterAway}`,
        "But",
        `${fixtureLabel} · ${scoreLabel(match)}${match.status.elapsed === null ? "" : ` · ${match.status.elapsed}’`}`,
      );
    }
    if (match.status.category === "halftime" && previous.status.category !== "halftime") {
      await notify(userId, match, "halftime", `${matchKey}:halftime`, "Mi-temps", `${fixtureLabel} · ${scoreLabel(match)}.`);
    }
    if (match.status.category === "finished" && previous.status.category !== "finished") {
      await notify(userId, match, "fulltime", `${matchKey}:fulltime:${match.status.code}`, "Fin du match", `${fixtureLabel} · ${scoreLabel(match)}.`);
    }
  }
}

async function notifyForRedCards(matches: FootballMatch[]) {
  const settings = await getFootballLiveSyncSettings();
  if (settings.maxEventFixturesPerCycle <= 0) return;
  const { matches: favorites } = await getFavoriteLiveFixtures(settings.maxEventFixturesPerCycle, matches);
  for (const match of favorites) {
    try {
      const recipients = await getFootballNotificationRecipients(match);
      if (!recipients.length) continue;
      const events = await fetchFootballRedCardEvents(match.id);
      for (const event of events) {
        const dedupe = `fixture:${match.id}:red:${event.id}`;
        const player = event.player.name ? ` · ${event.player.name}` : "";
        const minute = event.elapsed === null ? "" : ` · ${event.elapsed}’`;
        for (const userId of recipients) {
          await notify(
            userId,
            match,
            "red_card",
            dedupe,
            "Carton rouge",
            `${event.team.name ?? "Une équipe"}${player}${minute} · ${match.home.name} – ${match.away.name}`,
          );
        }
      }
    } catch (error) {
      logger.warn({ fixtureId: match.id }, "Could not check football events for a favorite fixture");
    }
  }
}

async function syncFootball() {
  if (running || !process.env.PG_URL || !process.env.API_FOOTBALL_KEY) return;
  running = true;
  try {
    let settings = await getFootballLiveSyncSettings();
    if (!settings.enabled) return;
    const wasQuotaPaused = settings.providerQuotaBlockedUntil !== null;
    const quotaPauseStillActive = settings.providerQuotaBlockedUntil !== null &&
      settings.providerQuotaBlockedUntil.getTime() > Date.now();
    if (quotaPauseStillActive) return;
    const requestPacingStillActive = settings.providerNextRequestAt !== null &&
      settings.providerNextRequestAt.getTime() > Date.now();
    if (requestPacingStillActive) return;
    const resumedAfterQuotaPause = wasQuotaPaused;
    if (!resumedAfterQuotaPause) await checkFootballProviderIfDue();
    settings = await getFootballLiveSyncSettings();
    const now = Date.now();
    if (settings.providerQuotaBlockedUntil && settings.providerQuotaBlockedUntil.getTime() > now) return;
    if (settings.providerNextRequestAt && settings.providerNextRequestAt.getTime() > now) return;
    if (!resumedAfterQuotaPause && now - lastRunAt < settings.intervalSeconds * 1000) return;
    lastRunAt = now;

    const liveResult = await getFootballMatches("live")
      .then((value) => ({ status: "fulfilled" as const, value }), (reason) => ({ status: "rejected" as const, reason }));
    const todayResult = await getFootballMatches("today")
      .then((value) => ({ status: "fulfilled" as const, value }), (reason) => ({ status: "rejected" as const, reason }));
    if (liveResult.status === "rejected" && todayResult.status === "rejected") throw liveResult.reason;
    const indexed = new Map<number, FootballMatch>();
    if (liveResult.status === "fulfilled") {
      for (const match of liveResult.value.data) indexed.set(match.id, match);
    }
    if (todayResult.status === "fulfilled") {
      for (const match of todayResult.value.data) indexed.set(match.id, match);
    }
    const matches = [...indexed.values()];
    for (const match of matches) {
      try { await notifyForMatch(match); }
      catch (error) { logger.warn({ fixtureId: match.id }, "Could not process football score notifications"); }
    }
    await notifyForRedCards(matches);
    await cleanupFootballCacheAndErrors();
  } catch (error) {
    const now = Date.now();
    if (now - lastWarningAt > 60_000) {
      lastWarningAt = now;
      logger.warn({ error }, "Football score sync cycle failed");
    }
  } finally {
    running = false;
  }
}

export function startFootballSync() {
  if (timer) return;
  if (!process.env.PG_URL) {
    logger.warn("Football score sync is idle because PG_URL is not set");
  } else if (!process.env.API_FOOTBALL_KEY) {
    logger.warn("Football score sync is idle because API_FOOTBALL_KEY is not set");
  }
  timer = setInterval(() => void syncFootball(), 15_000);
  void syncFootball();
}
