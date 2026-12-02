import { Request, Response, NextFunction } from "express";
import { db, appSettingsTable, sessionsTable, usersTable, type AppSettings } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";

// Paths that must keep working even while the app is in maintenance mode:
// the settings probe itself, health checks, and login (so an admin can sign
// in and turn maintenance back off).
const ALWAYS_ALLOWED_PREFIXES = ["/app-settings", "/healthz", "/auth/login"];

type FeatureMaintenance = {
  enabled: boolean;
  message: string | null;
  code: string;
  fallbackMessage: string;
};

function getFeatureMaintenance(req: Request, settings: AppSettings): FeatureMaintenance | null {
  if (req.path.startsWith("/football/")) {
    return {
      enabled: settings.liveScoresMaintenance,
      message: settings.liveScoresMaintenanceMessage,
      code: "live_scores_maintenance",
      fallbackMessage: "Les scores en direct sont temporairement en maintenance. Veuillez réessayer plus tard.",
    };
  }

  const isInternationalDepositRequest =
    (req.method === "GET" && req.path === "/ashtechpay/countries") ||
    (req.method === "POST" && req.path === "/ashtechpay/collect") ||
    (req.method === "POST" && req.path === "/deposits" && (req.body as { type?: unknown } | undefined)?.type === "international");

  if (isInternationalDepositRequest) {
    return {
      enabled: settings.internationalDepositMaintenance,
      message: settings.internationalDepositMaintenanceMessage,
      code: "international_deposit_maintenance",
      fallbackMessage: "Les dépôts internationaux sont temporairement en maintenance. Vous pouvez réessayer plus tard.",
    };
  }

  return null;
}

async function isAdminSession(req: Request): Promise<boolean> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) return false;
  const token = authHeader.slice(7);
  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(and(eq(sessionsTable.token, token), gt(sessionsTable.expiresAt, new Date())));
  if (!session) return false;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, session.userId));
  return user?.isAdmin === true;
}

export async function maintenanceGate(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (ALWAYS_ALLOWED_PREFIXES.some((p) => req.path.startsWith(p))) {
    next();
    return;
  }

  let [settings] = await db.select().from(appSettingsTable).limit(1);
  if (!settings) {
    // No row yet — auto-create defaults and let the request through.
    [settings] = await db.insert(appSettingsTable).values({}).returning();
  }
  const featureMaintenance = getFeatureMaintenance(req, settings);
  if (!settings.maintenanceMode && (!featureMaintenance || !featureMaintenance.enabled)) {
    next();
    return;
  }

  // Admins keep working during maintenance so they can manage the app.
  if (await isAdminSession(req)) {
    next();
    return;
  }

  if (!settings.maintenanceMode && featureMaintenance?.enabled) {
    res.status(503).json({
      error: "maintenance",
      code: featureMaintenance.code,
      message: featureMaintenance.message ?? featureMaintenance.fallbackMessage,
    });
    return;
  }

  res.status(503).json({
    error: "maintenance",
    message:
      settings.maintenanceMessage ??
      "L'application est actuellement en maintenance. Veuillez réessayer plus tard.",
  });
}
