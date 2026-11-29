import { db, referralBalancesTable, notificationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
export { calculateCommissionPoints, canTransitionPointDepositRequest } from "./referralPointsRules";

export type ReferralPointsTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function lockReferralBalance(
  tx: ReferralPointsTransaction,
  userId: number,
) {
  await tx
    .insert(referralBalancesTable)
    .values({ userId })
    .onConflictDoNothing();

  const [balance] = await tx
    .select()
    .from(referralBalancesTable)
    .where(eq(referralBalancesTable.userId, userId))
    .for("update");

  if (!balance) throw new Error("REFERRAL_BALANCE_NOT_FOUND");
  return balance;
}

export async function changeReferralBalance(
  tx: ReferralPointsTransaction,
  userId: number,
  delta: { available?: number; reserved?: number; used?: number },
) {
  const balance = await lockReferralBalance(tx, userId);
  const next = {
    available: balance.available + (delta.available ?? 0),
    reserved: balance.reserved + (delta.reserved ?? 0),
    used: balance.used + (delta.used ?? 0),
  };

  if (next.available < 0 || next.reserved < 0 || next.used < 0) {
    throw new Error("REFERRAL_BALANCE_INSUFFICIENT");
  }

  const [updated] = await tx
    .update(referralBalancesTable)
    .set({ ...next, updatedAt: new Date() })
    .where(eq(referralBalancesTable.userId, userId))
    .returning();

  return updated;
}

export async function addInAppNotification(
  tx: ReferralPointsTransaction,
  userId: number,
  title: string,
  message: string,
) {
  await tx.insert(notificationsTable).values({
    userId,
    title,
    message,
    isRead: false,
  });
}

