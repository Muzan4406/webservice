import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  GetFootballMatchesQueryParams,
  SaveFootballFavoriteBody,
  UpdateFootballNotificationPreferenceBody,
  UpdateAdminFootballConfigBody,
  GetAdminFootballBroadcastFixturesQueryParams,
  SaveAdminFootballBroadcastBody,
  AddAdminFootballBroadcastDomainBody,
} from "@workspace/api-zod";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { getDatabaseIssue } from "../lib/database-errors.js";
import { logger } from "../lib/logger";
import {
  FootballStreamError,
  addFootballStreamDomain,
  deleteFootballStream,
  deleteFootballStreamDomain,
  getFootballStreamForUser,
  listFootballStreamDomains,
  listFootballStreams,
  saveFootballStream,
  searchFootballFixturesForBroadcasts,
} from "../lib/football-stream-service";
import {
  FootballServiceError,
  checkFootballProvider,
  getFootballAdminSnapshot,
  getFootballEvents,
  getFootballLeagues,
  getFootballLineups,
  getFootballMatch,
  getFootballMatches,
  getFootballStandings,
  getFootballStatistics,
  getFootballUserFavorites,
  removeFootballFavorite,
  saveFootballFavorite,
  updateFootballSettings,
  updateFootballNotificationPreference,
} from "../lib/football-service";

const router: IRouter = Router();
const userRequestTimes = new Map<number, number[]>();

function userRateLimit(req: Request, res: Response, next: NextFunction) {
  const userId = (req as AuthRequest).userId;
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const now = Date.now();
  const times = (userRequestTimes.get(userId) ?? []).filter((time) => time > now - 60_000);
  if (times.length >= 120) {
    res.status(429).json({ error: "Trop de requêtes. Réessayez dans une minute." });
    return;
  }
  times.push(now);
  userRequestTimes.set(userId, times);
  next();
}

function adminOnly(req: AuthRequest, res: Response): boolean {
  if (!req.isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return false;
  }
  return true;
}

function reportError(res: Response, error: unknown, message: string) {
  if (error instanceof FootballServiceError) {
    res.status(error.statusCode).json({ error: error.message, code: error.code });
    return;
  }
  if (error instanceof FootballStreamError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  const databaseIssue = getDatabaseIssue(error);
  if (databaseIssue) {
    logger.error({ reason: databaseIssue.code }, message);
    res.status(503).json({ error: databaseIssue.message, code: databaseIssue.code });
    return;
  }
  logger.error({ error }, message);
  res.status(500).json({ error: "Une erreur inattendue est survenue." });
}

function parsePositiveId(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

router.get("/football/matches", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const parsed = GetFootballMatchesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "La période ou la date demandée est invalide." });
    return;
  }
  try {
    res.json(await getFootballMatches(parsed.data.view, parsed.data.date ?? undefined));
  } catch (error) {
    reportError(res, error, "Failed to load football matches");
  }
});

router.get("/football/matches/:fixtureId", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const fixtureId = parsePositiveId(req.params.fixtureId);
  if (!fixtureId) { res.status(400).json({ error: "Identifiant de match invalide." }); return; }
  try {
    const result = await getFootballMatch(fixtureId);
    if (!result.data) { res.status(404).json({ error: "Match introuvable." }); return; }
    res.json(result);
  } catch (error) {
    reportError(res, error, "Failed to load football match");
  }
});

router.get("/football/matches/:fixtureId/events", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const fixtureId = parsePositiveId(req.params.fixtureId);
  if (!fixtureId) { res.status(400).json({ error: "Identifiant de match invalide." }); return; }
  try { res.json(await getFootballEvents(fixtureId)); }
  catch (error) { reportError(res, error, "Failed to load football events"); }
});

router.get("/football/matches/:fixtureId/statistics", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const fixtureId = parsePositiveId(req.params.fixtureId);
  if (!fixtureId) { res.status(400).json({ error: "Identifiant de match invalide." }); return; }
  try { res.json(await getFootballStatistics(fixtureId)); }
  catch (error) { reportError(res, error, "Failed to load football statistics"); }
});

router.get("/football/matches/:fixtureId/lineups", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const fixtureId = parsePositiveId(req.params.fixtureId);
  if (!fixtureId) { res.status(400).json({ error: "Identifiant de match invalide." }); return; }
  try { res.json(await getFootballLineups(fixtureId)); }
  catch (error) { reportError(res, error, "Failed to load football lineups"); }
});

router.get("/football/matches/:fixtureId/broadcast", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const fixtureId = parsePositiveId(req.params.fixtureId);
  if (!fixtureId) { res.status(400).json({ error: "Identifiant de match invalide." }); return; }
  try {
    res.json({ broadcast: await getFootballStreamForUser(fixtureId) });
  } catch (error) {
    reportError(res, error, "Failed to load authorized football broadcast");
  }
});

router.get("/football/leagues", requireAuth, userRateLimit, async (_req, res): Promise<void> => {
  try { res.json(await getFootballLeagues()); }
  catch (error) { reportError(res, error, "Failed to load football leagues"); }
});

router.get("/football/standings", requireAuth, userRateLimit, async (req, res): Promise<void> => {
  const leagueId = parsePositiveId(req.query.leagueId);
  const season = parsePositiveId(typeof req.query.season === "string" ? req.query.season : undefined);
  if (!leagueId || !season) { res.status(400).json({ error: "Compétition ou saison invalide." }); return; }
  try { res.json(await getFootballStandings(leagueId, season)); }
  catch (error) { reportError(res, error, "Failed to load football standings"); }
});

router.get("/football/favorites", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  try { res.json(await getFootballUserFavorites(req.userId!)); }
  catch (error) { reportError(res, error, "Failed to load football favorites"); }
});

router.put("/football/favorites", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const parsed = SaveFootballFavoriteBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Les informations du favori sont invalides." });
    return;
  }
  try {
    const favorite = await saveFootballFavorite(req.userId!, parsed.data);
    res.json({ favorite });
  } catch (error) {
    reportError(res, error, "Failed to save football favorite");
  }
});

router.delete("/football/favorites/:type/:entityId", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const type = typeof req.params.type === "string" ? req.params.type : "";
  const entityId = parsePositiveId(req.params.entityId);
  if (!["team", "league", "fixture", "hidden_league"].includes(type) || !entityId) {
    res.status(400).json({ error: "Le favori demandé est invalide." });
    return;
  }
  try {
    await removeFootballFavorite(req.userId!, type, entityId);
    res.json({ success: true, message: "Préférence mise à jour." });
  } catch (error) {
    reportError(res, error, "Failed to remove football favorite");
  }
});

router.patch("/football/notifications", requireAuth, userRateLimit, async (req: AuthRequest, res): Promise<void> => {
  const parsed = UpdateFootballNotificationPreferenceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "La préférence de notifications est invalide." });
    return;
  }
  try {
    res.json(await updateFootballNotificationPreference(req.userId!, parsed.data.enabled));
  } catch (error) {
    reportError(res, error, "Failed to update football notifications");
  }
});

router.get("/admin/football/config", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  try { res.json(await getFootballAdminSnapshot()); }
  catch (error) { reportError(res, error, "Failed to load football configuration"); }
});

router.patch("/admin/football/config", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const parsed = UpdateAdminFootballConfigBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "La configuration reçue est invalide." });
    return;
  }
  try { res.json(await updateFootballSettings(parsed.data)); }
  catch (error) { reportError(res, error, "Failed to update football configuration"); }
});

router.post("/admin/football/check", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  try { res.json(await checkFootballProvider()); }
  catch (error) { reportError(res, error, "Failed to check football provider"); }
});

router.get("/admin/football/leagues", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  try { res.json(await getFootballLeagues(true)); }
  catch (error) { reportError(res, error, "Failed to load available football leagues"); }
});

router.get("/admin/football/broadcast-fixtures", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const parsed = GetAdminFootballBroadcastFixturesQueryParams.safeParse({
    view: req.query.view,
    date: req.query.date,
  });
  if (!parsed.success) {
    res.status(400).json({ error: "La période de recherche des matchs est invalide." });
    return;
  }
  if (parsed.data.date && !/^\d{4}-\d{2}-\d{2}$/.test(parsed.data.date)) {
    res.status(400).json({ error: "La date doit être au format AAAA-MM-JJ." });
    return;
  }
  try {
    res.json(await searchFootballFixturesForBroadcasts(parsed.data.view, parsed.data.date));
  } catch (error) {
    reportError(res, error, "Failed to search football fixtures for broadcasts");
  }
});

router.get("/admin/football/broadcasts", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  try { res.json(await listFootballStreams()); }
  catch (error) { reportError(res, error, "Failed to list football broadcasts"); }
});

router.put("/admin/football/broadcasts/:fixtureId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const fixtureId = parsePositiveId(req.params.fixtureId);
  if (!fixtureId) { res.status(400).json({ error: "Identifiant de match invalide." }); return; }
  const parsed = SaveAdminFootballBroadcastBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "La configuration de diffusion est invalide." });
    return;
  }
  try {
    const stream = await saveFootballStream(fixtureId, req.userId!, {
      ...parsed.data,
      embedUrl: parsed.data.embedUrl ?? null,
      startTime: parsed.data.startTime.toISOString(),
      endTime: parsed.data.endTime.toISOString(),
    });
    res.json(stream);
  } catch (error) {
    reportError(res, error, "Failed to save football broadcast");
  }
});

router.delete("/admin/football/broadcasts/:fixtureId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const fixtureId = parsePositiveId(req.params.fixtureId);
  if (!fixtureId) { res.status(400).json({ error: "Identifiant de match invalide." }); return; }
  try {
    const deleted = await deleteFootballStream(fixtureId);
    res.json({ success: deleted, message: deleted ? "Diffusion supprimée." : "Aucune diffusion à supprimer." });
  } catch (error) {
    reportError(res, error, "Failed to delete football broadcast");
  }
});

router.get("/admin/football/broadcast-domains", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  try { res.json(await listFootballStreamDomains()); }
  catch (error) { reportError(res, error, "Failed to list approved broadcast domains"); }
});

router.post("/admin/football/broadcast-domains", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const parsed = AddAdminFootballBroadcastDomainBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Le domaine ou la confirmation d’autorisation est invalide." });
    return;
  }
  try {
    res.json(await addFootballStreamDomain(
      parsed.data.hostname,
      req.userId!,
      parsed.data.confirmedAuthorized,
    ));
  } catch (error) {
    reportError(res, error, "Failed to approve broadcast domain");
  }
});

router.delete("/admin/football/broadcast-domains/:hostname", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  try {
    const deleted = await deleteFootballStreamDomain(req.params.hostname);
    res.json({ success: deleted, message: deleted ? "Domaine retiré." : "Domaine introuvable." });
  } catch (error) {
    reportError(res, error, "Failed to remove approved broadcast domain");
  }
});

export default router;
