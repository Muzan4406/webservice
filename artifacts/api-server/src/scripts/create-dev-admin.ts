import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool, usersTable } from "@workspace/db";
import { generateUserId } from "../lib/auth.js";

async function main() {
  if (
    process.env.NODE_ENV !== "development" ||
    !process.env.DATABASE_URL?.trim() ||
    process.env.PG_URL?.trim()
  ) {
    throw new Error("This script only creates a preview admin in the isolated Replit development database.");
  }

  const username = "preview-admin";
  const [existing] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.username, username))
    .limit(1);
  if (existing) {
    throw new Error("The preview-admin account already exists; its password was not changed.");
  }

  const password = randomBytes(18).toString("base64url");
  const [created] = await db
    .insert(usersTable)
    .values({
      username,
      phone: null,
      passwordHash: await bcrypt.hash(password, 12),
      userId: `MS-DEV-${randomBytes(4).toString("hex").toUpperCase()}`,
      referralCode: `DEV${randomBytes(8).toString("hex").toUpperCase()}`,
      country: "Togo",
      isAdmin: true,
    })
    .returning({ id: usersTable.id });

  await db
    .update(usersTable)
    .set({ userId: generateUserId(created.id) })
    .where(eq(usersTable.id, created.id));

  console.log(JSON.stringify({ username, password, userId: generateUserId(created.id) }));
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Failed to create preview admin.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
