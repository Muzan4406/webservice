import { pgTable, serial, integer, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const savedAccountIdsTable = pgTable(
  "saved_account_ids",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    accountId: text("account_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("saved_account_ids_user_account_unique").on(table.userId, table.accountId)],
);

export type SavedAccountId = typeof savedAccountIdsTable.$inferSelect;
