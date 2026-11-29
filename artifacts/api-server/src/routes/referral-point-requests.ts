import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  db,
  notificationsTable,
  pointDepositRequestEventsTable,
  pointDepositRequestsTable,
  referralPointsLedgerTable,
  usersTable,
} from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import { CreatePointDepositRequestBody } from "@workspace/api-zod";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { addInAppNotification, changeReferralBalance, lockReferralBalance } from "../lib/referralPoints";
import { sendPushNotification } from "../lib/pushNotifications";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const publicRequest = (request: typeof pointDepositRequestsTable.$inferSelect) => ({
  id: request.id,
  reference: request.reference,
  oneXbetAccountId: request.oneXbetAccountId,
  points: request.points,
  amount: request.amount,
  status: request.status,
  rejectionReason: request.rejectionReason,
  createdAt: request.createdAt,
  updatedAt: request.updatedAt,
  completedAt: request.completedAt,
});

router.get("/referral-deposit-requests", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  try {
    const rows = await db
      .select()
      .from(pointDepositRequestsTable)
      .where(eq(pointDepositRequestsTable.userId, req.userId!))
      .orderBy(desc(pointDepositRequestsTable.createdAt))
      .limit(50);
    res.json({ requests: rows.map(publicRequest) });
  } catch (error) {
    logger.error({ error }, "Failed to load point deposit requests");
    res.status(500).json({ error: "Impossible de charger vos demandes." });
  }
});

router.post("/referral-deposit-requests", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const parsed = CreatePointDepositRequestBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { clientRequestId, oneXbetAccountId, points } = parsed.data;
  if (!oneXbetAccountId.trim() || /[\u0000-\u001f]/.test(oneXbetAccountId)) {
    res.status(400).json({ error: "L’identifiant 1XBET est invalide." });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(pointDepositRequestsTable)
        .where(and(
          eq(pointDepositRequestsTable.userId, req.userId!),
          eq(pointDepositRequestsTable.clientRequestId, clientRequestId),
        ));
      if (existing) {
        if (existing.points !== points || existing.oneXbetAccountId !== oneXbetAccountId.trim()) {
          throw new Error("IDEMPOTENCY_KEY_REUSED");
        }
        return { request: existing, duplicate: true, adminIds: [] as number[] };
      }

      const balance = await lockReferralBalance(tx, req.userId!);
      // Recheck after taking the user's balance lock so concurrent retries stay idempotent.
      const [afterLock] = await tx
        .select()
        .from(pointDepositRequestsTable)
        .where(and(
          eq(pointDepositRequestsTable.userId, req.userId!),
          eq(pointDepositRequestsTable.clientRequestId, clientRequestId),
        ));
      if (afterLock) {
        if (afterLock.points !== points || afterLock.oneXbetAccountId !== oneXbetAccountId.trim()) {
          throw new Error("IDEMPOTENCY_KEY_REUSED");
        }
        return { request: afterLock, duplicate: true, adminIds: [] as number[] };
      }
      if (balance.available < points) throw new Error("INSUFFICIENT_POINTS");

      const reference = `PTS-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const [request] = await tx
        .insert(pointDepositRequestsTable)
        .values({
          reference,
          clientRequestId,
          userId: req.userId!,
          oneXbetAccountId: oneXbetAccountId.trim(),
          points,
          amount: points,
          status: "pending",
        })
        .returning();

      await tx.insert(pointDepositRequestEventsTable).values({
        requestId: request.id,
        fromStatus: null,
        toStatus: "pending",
        actorUserId: req.userId!,
        note: "Demande créée par l’utilisateur.",
      });
      await tx.insert(referralPointsLedgerTable).values({
        referrerId: req.userId!,
        requestId: request.id,
        eventType: "reserve",
        availableDelta: -points,
        reservedDelta: points,
        reference,
      });
      await changeReferralBalance(tx, req.userId!, {
        available: -points,
        reserved: points,
      });
      await addInAppNotification(
        tx,
        req.userId!,
        "Demande de dépôt reçue",
        `${points.toLocaleString()} points sont réservés pour votre dépôt 1XBET (${reference}).`,
      );
      const admins = await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(and(eq(usersTable.isAdmin, true), eq(usersTable.isBanned, false)));
      if (admins.length) {
        await tx.insert(notificationsTable).values(admins.map((admin) => ({
          userId: admin.id,
          title: "Demande de dépôt avec points",
          message: `Nouvelle demande ${reference} de ${points.toLocaleString()} XOF à créditer sur 1XBET.`,
          isRead: false,
        })));
      }
      return { request, duplicate: false, adminIds: admins.map((admin) => admin.id) };
    });

    if (!result.duplicate) {
      const [user] = await db.select({ pushToken: usersTable.pushToken }).from(usersTable).where(eq(usersTable.id, req.userId!));
      const admins = result.adminIds.length
        ? await db
            .select({ pushToken: usersTable.pushToken })
            .from(usersTable)
            .where(and(eq(usersTable.isAdmin, true), eq(usersTable.isBanned, false)))
        : [];
      void sendPushNotification([user?.pushToken], {
        title: "Demande de dépôt reçue",
        body: `${points.toLocaleString()} points sont réservés. Référence : ${result.request.reference}.`,
        data: { type: "point_deposit_request", requestId: result.request.id },
      });
      void sendPushNotification(admins.map((admin) => admin.pushToken), {
        title: "Demande de dépôt avec points",
        body: `Nouvelle demande de ${points.toLocaleString()} XOF (${result.request.reference}).`,
        data: { type: "new_point_deposit_request", requestId: result.request.id },
      });
    }

    res.status(result.duplicate ? 200 : 201).json(publicRequest(result.request));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INSUFFICIENT_POINTS") {
      res.status(409).json({ error: "Votre solde disponible est insuffisant." });
      return;
    }
    if (message === "IDEMPOTENCY_KEY_REUSED") {
      res.status(409).json({ error: "Cette demande a déjà été envoyée avec des informations différentes." });
      return;
    }
    logger.error({ error }, "Failed to create point deposit request");
    res.status(500).json({ error: "Impossible d’envoyer la demande pour le moment." });
  }
});

export default router;
