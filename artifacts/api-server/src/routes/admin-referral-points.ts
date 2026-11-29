import { Router, type IRouter, type Response } from "express";
import {
  db,
  depositsTable,
  pointDepositRequestEventsTable,
  pointDepositRequestsTable,
  referralBalancesTable,
  referralPointsLedgerTable,
  usersTable,
} from "@workspace/db";
import {
  AdjustAdminReferralPointsBody,
  GetAdminPointDepositRequestsQueryParams,
  GetAdminReferralPointsQueryParams,
  UpdateAdminPointDepositRequestBody,
} from "@workspace/api-zod";
import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  or,
  type SQL,
} from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import {
  addInAppNotification,
  canTransitionPointDepositRequest,
  changeReferralBalance,
} from "../lib/referralPoints";
import { sendPushNotification } from "../lib/pushNotifications";
import { logger } from "../lib/logger";

const router: IRouter = Router();
const PAGE_SIZE = 20;

function adminOnly(req: AuthRequest, res: Response): boolean {
  if (req.isAdmin) return true;
  res.status(403).json({ error: "Admin access required" });
  return false;
}

async function buildReferralSummary(userIds: number[]) {
  if (userIds.length === 0) return [];

  const [users, referrals, balances, commissions] = await Promise.all([
    db
      .select({ id: usersTable.id, userId: usersTable.userId, username: usersTable.username })
      .from(usersTable)
      .where(inArray(usersTable.id, userIds)),
    db
      .select({ id: usersTable.id, referredById: usersTable.referredById })
      .from(usersTable)
      .where(inArray(usersTable.referredById, userIds)),
    db.select().from(referralBalancesTable).where(inArray(referralBalancesTable.userId, userIds)),
    db
      .select({
        referrerId: referralPointsLedgerTable.referrerId,
        points: referralPointsLedgerTable.availableDelta,
      })
      .from(referralPointsLedgerTable)
      .where(and(
        inArray(referralPointsLedgerTable.referrerId, userIds),
        eq(referralPointsLedgerTable.eventType, "commission"),
      )),
  ]);

  const childrenByReferrer = new Map<number, number[]>();
  for (const referral of referrals) {
    if (referral.referredById == null) continue;
    const children = childrenByReferrer.get(referral.referredById) ?? [];
    children.push(referral.id);
    childrenByReferrer.set(referral.referredById, children);
  }

  const childIds = [...new Set([...childrenByReferrer.values()].flat())];
  const deposits = childIds.length
    ? await db
        .select({ userId: depositsTable.userId, amount: depositsTable.amount })
        .from(depositsTable)
        .where(and(
          eq(depositsTable.status, "validated"),
          inArray(depositsTable.userId, childIds),
        ))
    : [];
  const approvedByChild = new Map<number, number>();
  for (const deposit of deposits) {
    approvedByChild.set(
      deposit.userId,
      (approvedByChild.get(deposit.userId) ?? 0) + Number(deposit.amount),
    );
  }

  const balanceByUser = new Map(balances.map((balance) => [balance.userId, balance]));
  const commissionByUser = new Map<number, number>();
  for (const row of commissions) {
    commissionByUser.set(
      row.referrerId,
      (commissionByUser.get(row.referrerId) ?? 0) + row.points,
    );
  }

  return users.map((user) => {
    const children = childrenByReferrer.get(user.id) ?? [];
    const activeChildren = children.filter((childId) => approvedByChild.has(childId));
    const balance = balanceByUser.get(user.id);
    return {
      id: user.id,
      userId: user.userId,
      username: user.username,
      referralCount: children.length,
      activeReferralCount: activeChildren.length,
      approvedDepositTotal: children.reduce(
        (total, childId) => total + (approvedByChild.get(childId) ?? 0),
        0,
      ),
      totalPointsEarned: commissionByUser.get(user.id) ?? 0,
      balance: {
        available: balance?.available ?? 0,
        reserved: balance?.reserved ?? 0,
        used: balance?.used ?? 0,
      },
    };
  });
}

async function getPointHistory(userId: number) {
  const rows = await db
    .select({
      id: referralPointsLedgerTable.id,
      eventType: referralPointsLedgerTable.eventType,
      availableDelta: referralPointsLedgerTable.availableDelta,
      reservedDelta: referralPointsLedgerTable.reservedDelta,
      usedDelta: referralPointsLedgerTable.usedDelta,
      referredUserId: referralPointsLedgerTable.referredUserId,
      depositAmount: referralPointsLedgerTable.depositAmount,
      reference: referralPointsLedgerTable.reference,
      reason: referralPointsLedgerTable.reason,
      createdAt: referralPointsLedgerTable.createdAt,
      childUsername: usersTable.username,
    })
    .from(referralPointsLedgerTable)
    .leftJoin(usersTable, eq(referralPointsLedgerTable.referredUserId, usersTable.id))
    .where(eq(referralPointsLedgerTable.referrerId, userId))
    .orderBy(desc(referralPointsLedgerTable.createdAt))
    .limit(200);

  return rows.map((row) => ({
    id: row.id,
    eventType: row.eventType,
    points: Math.abs(row.availableDelta || row.reservedDelta || row.usedDelta),
    availableDelta: row.availableDelta,
    reservedDelta: row.reservedDelta,
    usedDelta: row.usedDelta,
    childUsername: row.childUsername,
    childUserId: row.referredUserId,
    depositAmount: row.depositAmount == null ? null : Number(row.depositAmount),
    reference: row.reference,
    reason: row.reason,
    createdAt: row.createdAt,
  }));
}

async function getReferralRecords(userId: number) {
  const referrals = await db
    .select({ id: usersTable.id, username: usersTable.username, createdAt: usersTable.createdAt })
    .from(usersTable)
    .where(eq(usersTable.referredById, userId))
    .orderBy(desc(usersTable.createdAt));
  const ids = referrals.map((referral) => referral.id);
  const deposits = ids.length
    ? await db
        .select({ userId: depositsTable.userId, amount: depositsTable.amount })
        .from(depositsTable)
        .where(and(eq(depositsTable.status, "validated"), inArray(depositsTable.userId, ids)))
    : [];
  const amounts = new Map<number, number>();
  for (const deposit of deposits) {
    amounts.set(deposit.userId, (amounts.get(deposit.userId) ?? 0) + Number(deposit.amount));
  }
  const commissions = await db
    .select({
      referredUserId: referralPointsLedgerTable.referredUserId,
      points: referralPointsLedgerTable.availableDelta,
    })
    .from(referralPointsLedgerTable)
    .where(and(
      eq(referralPointsLedgerTable.referrerId, userId),
      eq(referralPointsLedgerTable.eventType, "commission"),
    ));
  const earned = new Map<number, number>();
  for (const row of commissions) {
    if (row.referredUserId == null) continue;
    earned.set(row.referredUserId, (earned.get(row.referredUserId) ?? 0) + row.points);
  }
  return referrals.map((referral) => ({
    id: referral.id,
    username: referral.username,
    createdAt: referral.createdAt,
    isActive: amounts.has(referral.id),
    approvedDepositTotal: amounts.get(referral.id) ?? 0,
    pointsEarned: earned.get(referral.id) ?? 0,
  }));
}

function adminRequest(request: typeof pointDepositRequestsTable.$inferSelect, user: {
  id: number;
  userId: string;
  username: string;
}) {
  return {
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
    userId: user.id,
    userDisplayId: user.userId,
    username: user.username,
  };
}

router.get("/admin/referral-points", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const parsed = GetAdminReferralPointsQueryParams.safeParse(req.query);
  const page = parsed.success ? parsed.data.page ?? 1 : 1;
  const search = parsed.success ? parsed.data.search?.trim() : undefined;

  try {
    const candidateRows = search
      ? await db
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(or(
            ilike(usersTable.username, `%${search}%`),
            ilike(usersTable.userId, `%${search}%`),
            ilike(usersTable.referralCode, `%${search}%`),
          ))
      : await Promise.all([
          db.selectDistinct({ id: usersTable.referredById }).from(usersTable).where(isNotNull(usersTable.referredById)),
          db.selectDistinct({ id: referralPointsLedgerTable.referrerId }).from(referralPointsLedgerTable),
          db.selectDistinct({ id: referralBalancesTable.userId }).from(referralBalancesTable),
        ]).then(([referrers, ledgers, balances]) =>
          [...referrers, ...ledgers, ...balances].map((row) => ({ id: row.id })),
        );
    const ids = [...new Set(candidateRows.map((row) => row.id).filter((id): id is number => id != null))];
    const summaries = await buildReferralSummary(ids);
    summaries.sort((a, b) => b.totalPointsEarned - a.totalPointsEarned || a.username.localeCompare(b.username));
    const offset = (page - 1) * PAGE_SIZE;
    res.json({ items: summaries.slice(offset, offset + PAGE_SIZE), total: summaries.length, page });
  } catch (error) {
    logger.error({ error }, "Failed to load admin referral points");
    res.status(500).json({ error: "Impossible de charger les comptes de parrainage." });
  }
});

router.get("/admin/referral-points/:userId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ error: "Identifiant invalide." });
    return;
  }

  try {
    const [summary] = await buildReferralSummary([userId]);
    if (!summary) {
      res.status(404).json({ error: "Utilisateur introuvable." });
      return;
    }
    const [referrals, history] = await Promise.all([
      getReferralRecords(userId),
      getPointHistory(userId),
    ]);
    res.json({ summary, referrals, history });
  } catch (error) {
    logger.error({ error }, "Failed to load referral point details");
    res.status(500).json({ error: "Impossible de charger le détail du parrainage." });
  }
});

router.post("/admin/referral-points/:userId/adjust", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ error: "Identifiant invalide." });
    return;
  }
  const parsed = AdjustAdminReferralPointsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const reason = parsed.data.reason.trim();
  if (parsed.data.points === 0 || reason.length < 5) {
    res.status(400).json({ error: "Le montant et un motif détaillé sont obligatoires." });
    return;
  }

  try {
    const balance = await db.transaction(async (tx) => {
      const [user] = await tx.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.id, userId));
      if (!user) throw new Error("USER_NOT_FOUND");
      const updated = await changeReferralBalance(tx, userId, { available: parsed.data.points });
      await tx.insert(referralPointsLedgerTable).values({
        referrerId: userId,
        eventType: "adjustment",
        availableDelta: parsed.data.points,
        adminId: req.userId!,
        reason,
      });
      await addInAppNotification(
        tx,
        userId,
        "Mise à jour de vos points",
        `${Math.abs(parsed.data.points).toLocaleString()} points ${parsed.data.points > 0 ? "ajoutés" : "retirés"}. Motif : ${reason}`,
      );
      return updated;
    });
    const [user] = await db.select({ pushToken: usersTable.pushToken }).from(usersTable).where(eq(usersTable.id, userId));
    void sendPushNotification([user?.pushToken], {
      title: "Mise à jour de vos points",
      body: `${Math.abs(parsed.data.points).toLocaleString()} points ${parsed.data.points > 0 ? "ajoutés" : "retirés"}.`,
      data: { type: "referral_points_adjustment" },
    });
    res.json({ available: balance.available, reserved: balance.reserved, used: balance.used });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "REFERRAL_BALANCE_INSUFFICIENT") {
      res.status(409).json({ error: "Le solde disponible ne permet pas ce retrait de points." });
      return;
    }
    if (message === "USER_NOT_FOUND") {
      res.status(404).json({ error: "Utilisateur introuvable." });
      return;
    }
    logger.error({ error }, "Failed to adjust referral points");
    res.status(500).json({ error: "Impossible de modifier le solde." });
  }
});

router.get("/admin/point-deposit-requests", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const parsed = GetAdminPointDepositRequestsQueryParams.safeParse(req.query);
  const page = parsed.success ? parsed.data.page ?? 1 : 1;
  const status = parsed.success ? parsed.data.status : undefined;
  const search = parsed.success ? parsed.data.search?.trim() : undefined;

  try {
    const conditions: SQL[] = [];
    if (status) conditions.push(eq(pointDepositRequestsTable.status, status));
    if (search) {
      conditions.push(or(
        ilike(pointDepositRequestsTable.reference, `%${search}%`),
        ilike(pointDepositRequestsTable.oneXbetAccountId, `%${search}%`),
        ilike(usersTable.username, `%${search}%`),
        ilike(usersTable.userId, `%${search}%`),
      )!);
    }
    const where = conditions.length ? and(...conditions) : undefined;
    const rows = await db
      .select({ request: pointDepositRequestsTable, user: {
        id: usersTable.id,
        userId: usersTable.userId,
        username: usersTable.username,
      } })
      .from(pointDepositRequestsTable)
      .innerJoin(usersTable, eq(pointDepositRequestsTable.userId, usersTable.id))
      .where(where)
      .orderBy(desc(pointDepositRequestsTable.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE);
    const [countRow] = await db
      .select({ total: count() })
      .from(pointDepositRequestsTable)
      .innerJoin(usersTable, eq(pointDepositRequestsTable.userId, usersTable.id))
      .where(where);
    res.json({
      requests: rows.map(({ request, user }) => adminRequest(request, user)),
      total: Number(countRow?.total ?? 0),
      page,
    });
  } catch (error) {
    logger.error({ error }, "Failed to list point deposit requests");
    res.status(500).json({ error: "Impossible de charger les demandes de dépôt." });
  }
});

router.get("/admin/point-deposit-requests/:id", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Identifiant invalide." });
    return;
  }
  try {
    const [row] = await db
      .select({ request: pointDepositRequestsTable, user: {
        id: usersTable.id,
        userId: usersTable.userId,
        username: usersTable.username,
      } })
      .from(pointDepositRequestsTable)
      .innerJoin(usersTable, eq(pointDepositRequestsTable.userId, usersTable.id))
      .where(eq(pointDepositRequestsTable.id, id));
    if (!row) {
      res.status(404).json({ error: "Demande introuvable." });
      return;
    }
    const events = await db
      .select()
      .from(pointDepositRequestEventsTable)
      .where(eq(pointDepositRequestEventsTable.requestId, id))
      .orderBy(desc(pointDepositRequestEventsTable.createdAt));
    const actorIds = [...new Set(events.map((event) => event.actorUserId).filter((value): value is number => value != null))];
    const actors = actorIds.length
      ? await db.select({ id: usersTable.id, username: usersTable.username }).from(usersTable).where(inArray(usersTable.id, actorIds))
      : [];
    const actorNames = new Map(actors.map((actor) => [actor.id, actor.username]));
    res.json({
      request: adminRequest(row.request, row.user),
      events: events.map((event) => ({
        id: event.id,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        actorUsername: event.actorUserId == null ? null : actorNames.get(event.actorUserId) ?? null,
        note: event.note,
        createdAt: event.createdAt,
      })),
    });
  } catch (error) {
    logger.error({ error }, "Failed to load point deposit request details");
    res.status(500).json({ error: "Impossible de charger le détail de la demande." });
  }
});

router.patch("/admin/point-deposit-requests/:id", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!adminOnly(req, res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Identifiant invalide." });
    return;
  }
  const parsed = UpdateAdminPointDepositRequestBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const reason = parsed.data.reason?.trim() ?? "";
  if (parsed.data.status === "rejected" && reason.length < 5) {
    res.status(400).json({ error: "Un motif détaillé est obligatoire pour rejeter la demande." });
    return;
  }
  if (parsed.data.status === "completed" && parsed.data.confirmActualCredit !== true) {
    res.status(400).json({ error: "Confirmez que le crédit 1XBET a réellement été effectué." });
    return;
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(pointDepositRequestsTable)
        .where(eq(pointDepositRequestsTable.id, id))
        .for("update");
      if (!request) throw new Error("REQUEST_NOT_FOUND");
      if (request.status === parsed.data.status) return { request, changed: false };

      if (!canTransitionPointDepositRequest(request.status, parsed.data.status)) {
        throw new Error("INVALID_REQUEST_TRANSITION");
      }

      if (parsed.data.status === "completed") {
        await changeReferralBalance(tx, request.userId, {
          reserved: -request.points,
          used: request.points,
        });
        await tx.insert(referralPointsLedgerTable).values({
          referrerId: request.userId,
          requestId: request.id,
          eventType: "spend",
          reservedDelta: -request.points,
          usedDelta: request.points,
          reference: request.reference,
          adminId: req.userId!,
          reason: "Dépôt 1XBET crédité après vérification réelle.",
        });
      } else if (parsed.data.status === "rejected") {
        await changeReferralBalance(tx, request.userId, {
          available: request.points,
          reserved: -request.points,
        });
        await tx.insert(referralPointsLedgerTable).values({
          referrerId: request.userId,
          requestId: request.id,
          eventType: "release",
          availableDelta: request.points,
          reservedDelta: -request.points,
          reference: request.reference,
          adminId: req.userId!,
          reason,
        });
      }

      const [updated] = await tx
        .update(pointDepositRequestsTable)
        .set({
          status: parsed.data.status,
          rejectionReason: parsed.data.status === "rejected" ? reason : null,
          updatedAt: new Date(),
          completedAt: parsed.data.status === "completed" ? new Date() : null,
        })
        .where(eq(pointDepositRequestsTable.id, request.id))
        .returning();
      await tx.insert(pointDepositRequestEventsTable).values({
        requestId: request.id,
        fromStatus: request.status,
        toStatus: parsed.data.status,
        actorUserId: req.userId!,
        note: parsed.data.status === "rejected" ? reason : (
          parsed.data.status === "completed"
            ? "Crédit 1XBET confirmé par l’administrateur."
            : reason || null
        ),
      });

      const notification = parsed.data.status === "processing"
        ? ["Demande en traitement", `Votre demande ${request.reference} est en cours de traitement. Vos points restent réservés.`]
        : parsed.data.status === "approved"
          ? ["Demande approuvée", `Votre demande ${request.reference} est acceptée et attend le crédit réel sur 1XBET.`]
          : parsed.data.status === "completed"
            ? ["Dépôt 1XBET effectué", `${request.amount.toLocaleString()} XOF ont été crédités sur votre compte 1XBET (${request.reference}).`]
            : ["Demande rejetée", `${request.points.toLocaleString()} points ont été rendus à votre solde. Motif : ${reason}`];
      await addInAppNotification(tx, request.userId, notification[0], notification[1]);
      return { request: updated, changed: true };
    });

    const [user] = await db
      .select({ id: usersTable.id, userId: usersTable.userId, username: usersTable.username, pushToken: usersTable.pushToken })
      .from(usersTable)
      .where(eq(usersTable.id, outcome.request.userId));
    if (outcome.changed) {
      const title = parsed.data.status === "processing" ? "Demande en traitement"
        : parsed.data.status === "approved" ? "Demande approuvée"
        : parsed.data.status === "completed" ? "Dépôt 1XBET effectué"
        : "Demande rejetée";
      const body = parsed.data.status === "completed"
        ? `${outcome.request.amount.toLocaleString()} XOF ont été crédités sur votre compte 1XBET.`
        : parsed.data.status === "rejected"
          ? `${outcome.request.points.toLocaleString()} points ont été rendus à votre solde.`
          : `Votre demande ${outcome.request.reference} a été mise à jour.`;
      void sendPushNotification([user?.pushToken], {
        title,
        body,
        data: { type: "point_deposit_request_status", requestId: id, status: parsed.data.status },
      });
    }
    if (!user) {
      res.status(404).json({ error: "Utilisateur introuvable." });
      return;
    }
    res.json(adminRequest(outcome.request, user));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "REQUEST_NOT_FOUND") {
      res.status(404).json({ error: "Demande introuvable." });
      return;
    }
    if (message === "INVALID_REQUEST_TRANSITION") {
      res.status(409).json({ error: "Cette transition de statut n’est pas autorisée." });
      return;
    }
    if (message === "REFERRAL_BALANCE_INSUFFICIENT") {
      res.status(409).json({ error: "Le solde réservé de cette demande est incohérent." });
      return;
    }
    logger.error({ error }, "Failed to update point deposit request");
    res.status(500).json({ error: "Impossible de mettre à jour la demande." });
  }
});

export default router;
