import { pgTable, serial, integer, text, numeric, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const pendingSpDepositsTable = pgTable(
  "pending_sp_deposits",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    paymentProvider: text("payment_provider").notNull().default("ashtechpay"),
    providerReference: text("provider_reference"),
    providerTransactionId: text("provider_transaction_id"),
    otpUssdCode: text("otp_ussd_code"),
    externalReference: text("external_reference").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: text("currency").notNull(),
    payerCountry: text("payer_country").notNull(),
    oneXbetAccountId: text("one_xbet_account_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pending_sp_deposits_sendavapay_reference_unique").on(table.providerReference),
    uniqueIndex("pending_sp_deposits_provider_transaction_id_unique").on(table.providerTransactionId),
    uniqueIndex("pending_sp_deposits_external_reference_unique").on(table.externalReference),
  ],
);

export type PendingSpDeposit = typeof pendingSpDepositsTable.$inferSelect;
