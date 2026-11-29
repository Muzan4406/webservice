import {
  pgTable,
  serial,
  integer,
  text,
  timestamp,
  uniqueIndex,
  index,
  numeric,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { depositsTable } from "./deposits";
import { usersTable } from "./users";

/**
 * Current point totals are a transactional cache. The immutable ledger remains
 * the source of truth and can be used to rebuild these values.
 */
export const referralBalancesTable = pgTable("referral_balances", {
  userId: integer("user_id").primaryKey().references(() => usersTable.id, { onDelete: "restrict" }),
  available: integer("available").notNull().default(0),
  reserved: integer("reserved").notNull().default(0),
  used: integer("used").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const referralPointsLedgerTable = pgTable(
  "referral_points_ledger",
  {
    id: serial("id").primaryKey(),
    referrerId: integer("referrer_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
    referredUserId: integer("referred_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    depositId: integer("deposit_id").references(() => depositsTable.id, { onDelete: "restrict" }),
    requestId: integer("request_id").references(() => pointDepositRequestsTable.id, { onDelete: "restrict" }),
    eventType: text("event_type").notNull(),
    availableDelta: integer("available_delta").notNull().default(0),
    reservedDelta: integer("reserved_delta").notNull().default(0),
    usedDelta: integer("used_delta").notNull().default(0),
    depositAmount: numeric("deposit_amount", { precision: 12, scale: 2 }),
    reference: text("reference"),
    adminId: integer("admin_id").references(() => usersTable.id, { onDelete: "set null" }),
    reason: text("reason"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("referral_points_commission_deposit_unique")
      .on(table.depositId)
      .where(sql`${table.depositId} IS NOT NULL AND ${table.eventType} = 'commission'`),
    uniqueIndex("referral_points_request_event_unique")
      .on(table.requestId, table.eventType)
      .where(sql`${table.requestId} IS NOT NULL`),
    index("referral_points_referrer_created_idx").on(table.referrerId, table.createdAt),
  ],
);

export const pointDepositRequestsTable = pgTable(
  "point_deposit_requests",
  {
    id: serial("id").primaryKey(),
    reference: text("reference").notNull().unique(),
    clientRequestId: text("client_request_id").notNull(),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
    oneXbetAccountId: text("one_xbet_account_id").notNull(),
    points: integer("points").notNull(),
    amount: integer("amount").notNull(),
    status: text("status").notNull().default("pending"),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    uniqueIndex("point_deposit_requests_user_client_key_unique").on(
      table.userId,
      table.clientRequestId,
    ),
    index("point_deposit_requests_status_created_idx").on(table.status, table.createdAt),
    index("point_deposit_requests_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const pointDepositRequestEventsTable = pgTable(
  "point_deposit_request_events",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id").notNull().references(() => pointDepositRequestsTable.id, { onDelete: "restrict" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    actorUserId: integer("actor_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("point_deposit_request_events_request_idx").on(table.requestId, table.createdAt)],
);
