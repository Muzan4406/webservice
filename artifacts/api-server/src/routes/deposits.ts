import { Router, type IRouter } from "express";
import { db, depositsTable, usersTable, referralPointsLedgerTable, paymentConfigTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { CreateDepositBody, GetDepositsQueryParams, RejectDepositBody, ValidateDepositParams, RejectDepositParams } from "@workspace/api-zod";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { tg } from "../lib/telegram";
import { sendPushNotification, notifyAdmins } from "../lib/pushNotifications";
import {
  addInAppNotification,
  calculateCommissionPoints,
  changeReferralBalance,
} from "../lib/referralPoints";
import { logger } from "../lib/logger";
import { isDepositNetworkConfigured, isValidDepositAmount } from "../lib/deposit-validation";

const router: IRouter = Router();

router.get("/deposits", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const params = GetDepositsQueryParams.safeParse(req.query);
  const page = params.success ? (params.data.page ?? 1) : 1;
  const limit = params.success ? (params.data.limit ?? 20) : 20;
  const offset = (page - 1) * limit;

  const deposits = await db
    .select()
    .from(depositsTable)
    .where(eq(depositsTable.userId, req.userId!))
    .orderBy(desc(depositsTable.createdAt))
    .limit(limit)
    .offset(offset);

  const total = await db.$count(depositsTable, eq(depositsTable.userId, req.userId!));

  res.json({
    deposits: deposits.map((d) => ({
      ...d,
      amount: parseFloat(d.amount),
      rejectionReason: d.rejectionReason ?? null,
      referenceId: d.referenceId ?? null,
      screenshotUrl: d.screenshotUrl ?? null,
      country: d.country ?? null,
      internationalOperator: d.internationalOperator ?? null,
    })),
    total,
    page,
    limit,
  });
});

router.post("/deposits", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const parsed = CreateDepositBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { type, bookmaker, operator, oneXbetAccountId, amount, referenceId, screenshotUrl, country } = parsed.data;

  if (!isValidDepositAmount(amount)) {
    res.status(400).json({ error: "Le montant doit être un nombre entier entre 500 et 500 000 FCFA." });
    return;
  }
  if (country !== undefined && country !== "Togo") {
    res.status(400).json({ error: "Les dépôts sont actuellement disponibles uniquement au Togo." });
    return;
  }
  const [paymentConfig] = await db.select({
    tmoneyEnabled: paymentConfigTable.tmoneyEnabled,
    moovMoneyEnabled: paymentConfigTable.moovMoneyEnabled,
    moovMoneyNumber: paymentConfigTable.moovMoneyNumber,
    moovMoneyUssdCode: paymentConfigTable.moovMoneyUssdCode,
  }).from(paymentConfigTable).limit(1);
  if (!isDepositNetworkConfigured(operator, paymentConfig)) {
    res.status(400).json({ error: "Ce réseau Mobile Money est désactivé ou incomplet dans la configuration." });
    return;
  }
  if (!screenshotUrl?.startsWith("/api/uploads/")) {
    res.status(400).json({ error: "Une capture d'écran valide du paiement est obligatoire." });
    return;
  }

  // Check unique referenceId (also enforced at the DB level as a safety net against races)
  if (referenceId) {
    const existing = await db
      .select()
      .from(depositsTable)
      .where(eq(depositsTable.referenceId, referenceId));
    if (existing.length > 0) {
      res.status(400).json({ error: "Reference ID already used" });
      return;
    }
  }

  let deposit;
  try {
    [deposit] = await db
      .insert(depositsTable)
      .values({
        userId: req.userId!,
        type,
        bookmaker,
        operator,
        oneXbetAccountId,
        amount: String(amount),
        referenceId,
        screenshotUrl,
        country: "Togo",
        status: "pending",
      })
      .returning();
  } catch (err: any) {
    if (err?.code === "23505") {
      res.status(400).json({ error: "Reference ID already used" });
      return;
    }
    throw err;
  }

  const [user] = await db.select({ username: usersTable.username, userId: usersTable.userId }).from(usersTable).where(eq(usersTable.id, deposit.userId));
  tg.depositCreated({
    username: user?.username ?? deposit.userId,
    userId: user?.userId ?? String(deposit.userId),
    amount: parseFloat(deposit.amount),
    type: deposit.type,
    bookmaker: deposit.bookmaker,
    operator: deposit.operator,
    oneXbetAccountId: deposit.oneXbetAccountId,
    country: deposit.country,
  });

  // Notify admins of new deposit
  notifyAdmins({
    title: "💰 Nouveau dépôt",
    body: `${user?.username ?? "Utilisateur"} a soumis un dépôt de ${parseFloat(deposit.amount).toLocaleString()} XOF`,
    data: { type: "new_deposit", depositId: deposit.id },
  });

  res.status(201).json({
    ...deposit,
    amount: parseFloat(deposit.amount),
    rejectionReason: null,
    referenceId: deposit.referenceId ?? null,
    screenshotUrl: deposit.screenshotUrl ?? null,
    country: deposit.country ?? null,
    internationalOperator: deposit.internationalOperator ?? null,
  });
});

router.put("/deposits/:id/validate", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!req.isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);

  try {
    const result = await db.transaction(async (tx) => {
      const [lockedDeposit] = await tx
        .select()
        .from(depositsTable)
        .where(eq(depositsTable.id, id))
        .for("update");
      if (!lockedDeposit) throw new Error("DEPOSIT_NOT_FOUND");
      if (lockedDeposit.status === "validated") {
        return { deposit: lockedDeposit, changed: false, commission: 0, referrerId: null as number | null };
      }
      if (lockedDeposit.status !== "pending" && lockedDeposit.status !== "rejected") {
        throw new Error("DEPOSIT_STATUS_NOT_APPROVABLE");
      }

      const [deposit] = await tx
        .update(depositsTable)
        .set({ status: "validated", rejectionReason: null, updatedAt: new Date() })
        .where(eq(depositsTable.id, id))
        .returning();

      const [owner] = await tx
        .select({ referredById: usersTable.referredById })
        .from(usersTable)
        .where(eq(usersTable.id, deposit.userId));
      let commission = 0;
      let referrerId: number | null = null;

      const [referrer] = owner?.referredById != null
        ? await tx
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(eq(usersTable.id, owner.referredById))
        : [];

      if (owner?.referredById != null && referrer) {
        const points = calculateCommissionPoints(deposit.amount);
        if (points > 0) {
          const [ledgerEntry] = await tx
            .insert(referralPointsLedgerTable)
            .values({
              referrerId: owner.referredById,
              referredUserId: deposit.userId,
              depositId: deposit.id,
              eventType: "commission",
              availableDelta: points,
              depositAmount: deposit.amount,
              reference: deposit.referenceId ?? deposit.providerReference ?? `deposit-${deposit.id}`,
            })
            .onConflictDoNothing()
            .returning();

          if (ledgerEntry) {
            await changeReferralBalance(tx, owner.referredById, { available: points });
            await addInAppNotification(
              tx,
              owner.referredById,
              "Nouveaux points de parrainage",
              `Votre filleul a validé un dépôt de ${Number(deposit.amount).toLocaleString()} XOF. Vous gagnez ${points.toLocaleString()} points.`,
            );
            commission = points;
            referrerId = owner.referredById;
          }
        }
      }

      await addInAppNotification(
        tx,
        deposit.userId,
        "✅ Dépôt validé",
        `Votre dépôt de ${Number(deposit.amount).toLocaleString()} XOF a été validé.`,
      );
      return { deposit, changed: true, commission, referrerId };
    });

    if (!result.changed) {
      const [user] = await db
        .select({ username: usersTable.username })
        .from(usersTable)
        .where(eq(usersTable.id, result.deposit.userId));
      res.json({
        ...result.deposit,
        amount: parseFloat(result.deposit.amount),
        username: user?.username,
        commissionPoints: 0,
      });
      return;
    }

    const [user] = await db
      .select({ username: usersTable.username, userId: usersTable.userId, pushToken: usersTable.pushToken })
      .from(usersTable)
      .where(eq(usersTable.id, result.deposit.userId));

    tg.depositValidated({
      username: user?.username ?? String(result.deposit.userId),
      userId: user?.userId ?? String(result.deposit.userId),
      amount: parseFloat(result.deposit.amount),
      depositId: result.deposit.id,
    });
    void sendPushNotification([user?.pushToken], {
      title: "✅ Dépôt validé",
      body: `Votre dépôt de ${parseFloat(result.deposit.amount).toLocaleString()} XOF a été validé.`,
      data: { type: "deposit_validated", depositId: result.deposit.id },
    });

    if (result.commission > 0 && result.referrerId != null) {
      const [referrer] = await db
        .select({ pushToken: usersTable.pushToken })
        .from(usersTable)
        .where(eq(usersTable.id, result.referrerId));
      void sendPushNotification([referrer?.pushToken], {
        title: "Nouveaux points de parrainage",
        body: `Vous avez gagné ${result.commission.toLocaleString()} points après le dépôt validé de votre filleul.`,
        data: { type: "referral_points_earned", depositId: result.deposit.id },
      });
    }

    res.json({
      ...result.deposit,
      amount: parseFloat(result.deposit.amount),
      username: user?.username,
      commissionPoints: result.commission,
      rejectionReason: null,
      referenceId: result.deposit.referenceId ?? null,
      screenshotUrl: result.deposit.screenshotUrl ?? null,
      country: result.deposit.country ?? null,
      internationalOperator: result.deposit.internationalOperator ?? null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "DEPOSIT_NOT_FOUND") {
      res.status(404).json({ error: "Deposit not found" });
      return;
    }
    if (message === "DEPOSIT_STATUS_NOT_APPROVABLE") {
      res.status(409).json({ error: "Ce dépôt ne peut pas être validé dans son état actuel." });
      return;
    }
    logger.error({ error, depositId: id }, "Failed to validate deposit with referral commission");
    res.status(500).json({ error: "Impossible de valider le dépôt." });
  }
});

router.put("/deposits/:id/reject", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (!req.isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return;
  }

  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);

  const parsed = RejectDepositBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let rejectionResult;
  try {
    rejectionResult = await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(depositsTable)
        .where(eq(depositsTable.id, id))
        .for("update");
      if (!locked) throw new Error("DEPOSIT_NOT_FOUND");
      if (locked.status === "rejected") return { deposit: locked, changed: false };
      if (locked.status !== "pending") throw new Error("DEPOSIT_STATUS_NOT_REJECTABLE");
      const [updated] = await tx
        .update(depositsTable)
        .set({ status: "rejected", rejectionReason: parsed.data.reason, updatedAt: new Date() })
        .where(eq(depositsTable.id, id))
        .returning();
      await addInAppNotification(
        tx,
        updated.userId,
        "❌ Dépôt rejeté",
        `Votre dépôt de ${Number(updated.amount).toLocaleString()} XOF a été rejeté. Motif : ${parsed.data.reason}`,
      );
      return { deposit: updated, changed: true };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "DEPOSIT_NOT_FOUND") {
      res.status(404).json({ error: "Deposit not found" });
      return;
    }
    if (message === "DEPOSIT_STATUS_NOT_REJECTABLE") {
      res.status(409).json({ error: "Seul un dépôt en attente peut être rejeté." });
      return;
    }
    logger.error({ error, depositId: id }, "Failed to reject deposit");
    res.status(500).json({ error: "Impossible de rejeter le dépôt." });
    return;
  }

  const { deposit, changed } = rejectionResult;
  if (!changed) {
    const [alreadyRejectedUser] = await db
      .select({ username: usersTable.username })
      .from(usersTable)
      .where(eq(usersTable.id, deposit.userId));
    res.json({
      ...deposit,
      amount: parseFloat(deposit.amount),
      username: alreadyRejectedUser?.username,
      referenceId: deposit.referenceId ?? null,
      screenshotUrl: deposit.screenshotUrl ?? null,
      country: deposit.country ?? null,
      internationalOperator: deposit.internationalOperator ?? null,
    });
    return;
  }

  const [user] = await db.select({ username: usersTable.username, userId: usersTable.userId, pushToken: usersTable.pushToken }).from(usersTable).where(eq(usersTable.id, deposit.userId));

  tg.depositRejected({
    username: user?.username ?? String(deposit.userId),
    userId: user?.userId ?? String(deposit.userId),
    amount: parseFloat(deposit.amount),
    depositId: deposit.id,
    reason: deposit.rejectionReason,
  });

  // In-app notification is written in the same transaction as the status change.
  void sendPushNotification([user?.pushToken], {
    title: "❌ Dépôt rejeté",
    body: `Votre dépôt de ${parseFloat(deposit.amount).toLocaleString()} XOF a été rejeté. Motif : ${parsed.data.reason}`,
    data: { type: "deposit_rejected", depositId: deposit.id },
  });
  res.json({ ...deposit, amount: parseFloat(deposit.amount), username: user?.username, referenceId: deposit.referenceId ?? null, screenshotUrl: deposit.screenshotUrl ?? null, country: deposit.country ?? null, internationalOperator: deposit.internationalOperator ?? null });
});

router.delete("/deposits/:id", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);

  const [existing] = await db.select().from(depositsTable).where(eq(depositsTable.id, id));
  if (!existing) { res.status(404).json({ error: "Deposit not found" }); return; }

  if (!req.isAdmin) {
    res.status(403).json({ error: "Réservé aux administrateurs" }); return;
  }

  if (existing.status === "validated") {
    res.status(409).json({ error: "Un dépôt validé est conservé pour protéger l’historique et les points associés." });
    return;
  }

  await db.delete(depositsTable).where(eq(depositsTable.id, id));
  res.json({ success: true });
});

export default router;
