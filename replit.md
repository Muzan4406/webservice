# Muzan Service

A French-language financial/gaming platform (sports betting / points system). Monorepo with a React/Vite frontend and an Express/TypeScript backend.

## Stack

| Layer | Tech |
|-------|------|
| Frontend | React 19, Vite 8, Tailwind CSS 4, TanStack Query, Wouter, shadcn/ui |
| Backend | Express 5, TypeScript, tsx (dev server) |
| Database | PostgreSQL via Drizzle ORM |
| File storage | Google Cloud Storage via Replit Object Storage sidecar |
| Alerts | Telegram bot (optional) |

## Project structure

```
artifacts/
  vitrine/      # React/Vite frontend (port 5000)
  api-server/   # Express backend (port 3000)
lib/
  db/           # Drizzle ORM schema + client (@workspace/db)
  api-zod/      # Shared Zod schemas (@workspace/api-zod)
  api-client-react/  # TanStack Query API client (@workspace/api-client-react)
  api-spec/     # Orval code-gen spec
```

## Running the project

Two workflows run in parallel:

- **Start application** — frontend dev server at port 5000
- **Start Backend** — backend API at port 3000

Run both via the **Project** workflow (run button).

## Required secrets

Set these in Replit Secrets before the backend will start:

| Secret | Description |
|--------|-------------|
| `PG_URL` | PostgreSQL connection string (e.g. from Supabase or Neon); required in production |

In Replit development, the app uses the isolated `DATABASE_URL` only when `PG_URL`
is absent. This keeps preview data separate from the production database.

Optional secrets (silently skipped if absent):

| Secret | Description |
|--------|-------------|
| `TELEGRAM_BOT_TOKEN` | Telegram bot token for admin alerts |
| `TELEGRAM_CHAT_ID` | Telegram chat ID for admin alerts |

## Database

The `lib/db` package uses Drizzle Kit. To push schema changes to the database:

```bash
cd lib/db && PG_URL=<your-url> pnpm run push
```

## Package management

Uses **pnpm workspaces**. Install all dependencies from the root:

```bash
pnpm install
```

## Production build (Hostinger / VPS)

```bash
pnpm install --frozen-lockfile
pnpm run build
NODE_ENV=production PORT=3000 node artifacts/api-server/dist/index.cjs
```

In production, Express serves the React frontend as static files — a single
Node.js process handles everything. See `HOSTINGER.md` for the full deployment
guide (PM2, Nginx/Apache reverse proxy, SSL).

**Build output:**
- `artifacts/api-server/dist/index.cjs` — backend bundle (fully self-contained, no `node_modules` needed at runtime)
- `artifacts/vitrine/dist/` — frontend static files (served by Express)

**Required env vars for production** (see `.env.example`):

| Variable | Description |
|----------|-------------|
| `NODE_ENV` | Must be `production` |
| `PORT` | Server port (default: `3000`) |
| `PG_URL` | PostgreSQL connection string |

## Replit setup notes

- Dependencies installed via `pnpm install` from the workspace root (resolves all workspace packages).
- Both workflows verified running and healthy on Replit (August 2026):
  - **Start Backend** — Express API on port 3000; logs `Server listening` on startup. Reports `PG_URL is not set` until the secret is added, but the process stays up.
  - **Start application** — Vite dev server on port 5000; frontend renders the login page correctly.
- `PG_URL` is needed for production and for connecting Replit development to the external PostgreSQL database. Without it, Replit development uses its separate `DATABASE_URL`.
- The development-only preview administrator can be recreated with `NODE_ENV=development pnpm --filter @workspace/api-server run create-dev-admin`. The command refuses to run against `PG_URL` and never resets an existing account.

## User preferences

- Keep existing project structure and stack — do not restructure or migrate.
