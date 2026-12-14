---
name: External PostgreSQL schema sync
description: Safely align this project's Drizzle schema with the external Supabase database.
---

Do not accept Drizzle push prompts that propose truncating populated tables to add uniqueness. First compare the live catalog with the schema, including existing unique indexes. For migrated indexes, use matching explicit `uniqueIndex` declarations where the database already has standalone indexes, then apply only the reviewed additive migrations needed.

**Why:** The external database contains migration-created unique indexes that can be misread as missing constraints, causing Drizzle Kit to offer truncation even when equivalent uniqueness already exists.

**How to apply:** Confirm the external target, inspect tables/columns/indexes read-only, avoid `push-force`, and apply reviewed additive migrations transactionally. Verify the table and column diff afterward.
