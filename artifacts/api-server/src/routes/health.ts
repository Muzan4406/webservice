import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import {
  appSettingsTable,
  db,
  depositsTable,
  footballApiErrorsTable,
  footballApiUsageTable,
  footballDataCacheTable,
  footballFavoritesTable,
  footballNotifiedEventsTable,
  footballProviderSettingsTable,
  footballStreamDomainsTable,
  footballStreamsTable,
  footballSyncFixturesTable,
  footballUserPreferencesTable,
  pendingSpDepositsTable,
  usersTable,
  vipPaymentsTable,
} from "@workspace/db";
import { getDatabaseIssue } from "../lib/database-errors.js";
import { logger } from "../lib/logger.js";

const router: IRouter = Router();

router.get("/healthz", async (_req, res): Promise<void> => {
  if (!process.env.PG_URL) {
    res.status(503).json({ status: "unavailable", reason: "database_not_configured" });
    return;
  }

  try {
    // Zero-row queries verify the tables and columns used by login, VIP, and
    // Ashtechpay initiation/status flows without reading customer records.
    const checks: Array<[string, () => Promise<unknown>]> = [
      ["accounts", () => db.select({ id: usersTable.id, vipExpiresAt: usersTable.vipExpiresAt }).from(usersTable).limit(0)],
      ["app_settings", () => db.select({
        id: appSettingsTable.id,
        vipPrice: appSettingsTable.vipPriceFcfa,
        internationalDepositMaintenance: appSettingsTable.internationalDepositMaintenance,
        internationalDepositMaintenanceMessage: appSettingsTable.internationalDepositMaintenanceMessage,
        liveScoresMaintenance: appSettingsTable.liveScoresMaintenance,
        liveScoresMaintenanceMessage: appSettingsTable.liveScoresMaintenanceMessage,
      }).from(appSettingsTable).limit(0)],
      ["vip_payments", () => db.select({
        id: vipPaymentsTable.id,
        orderId: vipPaymentsTable.externalReference,
        transactionId: vipPaymentsTable.providerTransactionId,
        provider: vipPaymentsTable.paymentProvider,
        otpUssdCode: vipPaymentsTable.otpUssdCode,
      }).from(vipPaymentsTable).limit(0)],
      ["international_deposits", () => db.select({
        id: pendingSpDepositsTable.id,
        orderId: pendingSpDepositsTable.externalReference,
        transactionId: pendingSpDepositsTable.providerTransactionId,
        provider: pendingSpDepositsTable.paymentProvider,
        otpUssdCode: pendingSpDepositsTable.otpUssdCode,
      }).from(pendingSpDepositsTable).limit(0)],
      ["deposits", () => db.select({
        id: depositsTable.id,
        reference: depositsTable.providerReference,
        provider: depositsTable.paymentProvider,
      }).from(depositsTable).limit(0)],
      ["football_provider_settings", () => db.select().from(footballProviderSettingsTable).limit(0)],
      ["football_data_cache", () => db.select().from(footballDataCacheTable).limit(0)],
      ["football_api_usage", () => db.select().from(footballApiUsageTable).limit(0)],
      ["football_api_errors", () => db.select().from(footballApiErrorsTable).limit(0)],
      ["football_favorites", () => db.select().from(footballFavoritesTable).limit(0)],
      ["football_user_preferences", () => db.select().from(footballUserPreferencesTable).limit(0)],
      ["football_notified_events", () => db.select().from(footballNotifiedEventsTable).limit(0)],
      ["football_sync_fixtures", () => db.select().from(footballSyncFixturesTable).limit(0)],
      ["football_streams", () => db.select().from(footballStreamsTable).limit(0)],
      ["football_stream_domains", () => db.select().from(footballStreamDomainsTable).limit(0)],
    ];
    for (const [check, run] of checks) {
      try {
        await run();
      } catch (error) {
        const issue = getDatabaseIssue(error);
        logger.error({ check, reason: issue?.code ?? "database_error" }, "Database readiness check failed");
        res.status(503).json({
          status: "unavailable",
          reason: issue?.code ?? "database_error",
          check,
        });
        return;
      }
    }
    res.json(HealthCheckResponse.parse({
      status: "ok",
      database: "ready",
      schema: "vip-expiry-v1",
      paymentSchema: "ashtechpay-v1",
      footballSchema: "quota-streams-v1",
    }));
  } catch (error) {
    const issue = getDatabaseIssue(error);
    logger.error({ check: "health_response", reason: issue?.code ?? "database_error" }, "Database readiness check failed");
    res.status(503).json({
      status: "unavailable",
      reason: issue?.code ?? "database_error",
      check: "health_response",
    });
  }
});

export default router;
