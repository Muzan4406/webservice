import { Router, type IRouter } from "express";
import {
  db,
  depositsTable,
  referralBalancesTable,
  referralPointsLedgerTable,
  usersTable,
} from "@workspace/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router: IRouter = Router();

router.get("/referrals", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  try {
    const user = req.user!;
    const referrals = await db
      .select({ id: usersTable.id, username: usersTable.username, createdAt: usersTable.createdAt })
      .from(usersTable)
      .where(eq(usersTable.referredById, user.id))
      .orderBy(desc(usersTable.createdAt));

    const childIds = referrals.map((referral) => referral.id);
    const approvedDeposits = childIds.length
      ? await db
          .select({
            userId: depositsTable.userId,
            amount: depositsTable.amount,
          })
          .from(depositsTable)
          .where(and(eq(depositsTable.status, "validated"), inArray(depositsTable.userId, childIds)))
      : [];

    const approvedByChild = new Map<number, number>();
    for (const deposit of approvedDeposits) {
      approvedByChild.set(
        deposit.userId,
        (approvedByChild.get(deposit.userId) ?? 0) + Number(deposit.amount),
      );
    }

    const ledgerRows = await db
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
      .where(eq(referralPointsLedgerTable.referrerId, user.id))
      .orderBy(desc(referralPointsLedgerTable.createdAt))
      .limit(100);

    const commissionTotals = await db
      .select({
        referredUserId: referralPointsLedgerTable.referredUserId,
        points: sql<number>`coalesce(sum(${referralPointsLedgerTable.availableDelta}), 0)`,
      })
      .from(referralPointsLedgerTable)
      .where(and(
        eq(referralPointsLedgerTable.referrerId, user.id),
        eq(referralPointsLedgerTable.eventType, "commission"),
      ))
      .groupBy(referralPointsLedgerTable.referredUserId);

    const commissionsByChild = new Map<number, number>();
    for (const row of commissionTotals) {
      if (row.referredUserId != null) {
        commissionsByChild.set(
          row.referredUserId,
          Number(row.points),
        );
      }
    }
    const totalPointsEarned = commissionTotals.reduce((total, row) => total + Number(row.points), 0);

    const [balance] = await db
      .select()
      .from(referralBalancesTable)
      .where(eq(referralBalancesTable.userId, user.id));

    res.json({
      referralCode: user.referralCode,
      referralCount: referrals.length,
      activeReferralCount: approvedByChild.size,
      approvedDepositTotal: approvedByChild.size
        ? [...approvedByChild.values()].reduce((total, amount) => total + amount, 0)
        : 0,
      totalPointsEarned,
      balance: {
        available: balance?.available ?? 0,
        reserved: balance?.reserved ?? 0,
        used: balance?.used ?? 0,
      },
      referrals: referrals.map((referral) => ({
        id: referral.id,
        username: referral.username,
        createdAt: referral.createdAt,
        isActive: approvedByChild.has(referral.id),
        approvedDepositTotal: approvedByChild.get(referral.id) ?? 0,
        pointsEarned: commissionsByChild.get(referral.id) ?? 0,
      })),
      history: ledgerRows.map((row) => ({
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
      })),
    });
  } catch (error) {
    logger.error({ error }, "Failed to load referral points");
    res.status(500).json({ error: "Impossible de charger votre parrainage." });
  }
});

export default router;
