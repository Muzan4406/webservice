import { defineConfig } from "drizzle-kit";
import path from "path";

const databaseUrl = process.env.PG_URL?.trim() ||
  (process.env.NODE_ENV === "development" ? process.env.DATABASE_URL?.trim() : undefined);

if (!databaseUrl) throw new Error("Configure PG_URL (or DATABASE_URL in development) before pushing the schema.");

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl,
  },
});
