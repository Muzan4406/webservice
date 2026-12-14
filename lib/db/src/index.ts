import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

export const databaseUrl = process.env.PG_URL?.trim() ||
  (process.env.NODE_ENV === "development" ? process.env.DATABASE_URL?.trim() : undefined);
export const isDatabaseConfigured = Boolean(databaseUrl);

if (!databaseUrl) {
  console.warn(
    "[db] No development or production PostgreSQL URL is configured — database queries will fail.",
  );
}

export const pool = new Pool({ connectionString: databaseUrl });
export const db = drizzle(pool, { schema });

export * from "./schema";
