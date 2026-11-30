import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";

export const footballProviderSettingsTable = pgTable(
  "football_provider_settings",
  {
    id: integer("id").primaryKey().default(1),
    enabled: boolean("enabled").notNull().default(false),
    provider: text("provider").notNull().default("api-football-v3"),
    baseUrl: text("base_url").notNull().default("https://v3.football.api-sports.io"),
    timezone: text("timezone").notNull().default("Africa/Lome"),
    liveRefreshSeconds: integer("live_refresh_seconds").notNull().default(45),
    upcomingCacheSeconds: integer("upcoming_cache_seconds").notNull().default(600),
    finishedCacheHours: integer("finished_cache_hours").notNull().default(24),
    requestLimitPerMinute: integer("request_limit_per_minute").notNull().default(10),
    requestLimitPerDay: integer("request_limit_per_day").notNull().default(0),
    maxEventFixturesPerCycle: integer("max_event_fixtures_per_cycle").notNull().default(2),
    featuredLeagueIds: jsonb("featured_league_ids").$type<number[]>().notNull().default(sql`'[]'::jsonb`),
    lastProviderCheckAt: timestamp("last_provider_check_at"),
    lastProviderStatus: text("last_provider_status"),
    providerQuotaCurrent: integer("provider_quota_current"),
    providerQuotaLimit: integer("provider_quota_limit"),
    providerQuotaBlockedUntil: timestamp("provider_quota_blocked_until"),
    providerNextRequestAt: timestamp("provider_next_request_at"),
    providerQuotaTokens: doublePrecision("provider_quota_tokens").notNull().default(0),
    providerQuotaTokensUpdatedAt: timestamp("provider_quota_tokens_updated_at"),
    lastSuccessAt: timestamp("last_success_at"),
    lastError: text("last_error"),
    lastErrorAt: timestamp("last_error_at"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check("football_provider_settings_singleton_id_check", sql`${table.id} = 1`),
    check("football_live_refresh_seconds_check", sql`${table.liveRefreshSeconds} BETWEEN 30 AND 60`),
    check("football_upcoming_cache_seconds_check", sql`${table.upcomingCacheSeconds} BETWEEN 60 AND 86400`),
    check("football_finished_cache_hours_check", sql`${table.finishedCacheHours} BETWEEN 1 AND 720`),
    check("football_request_limit_per_minute_check", sql`${table.requestLimitPerMinute} BETWEEN 1 AND 120`),
    check("football_request_limit_per_day_check", sql`${table.requestLimitPerDay} >= 0`),
    check("football_max_event_fixtures_check", sql`${table.maxEventFixturesPerCycle} BETWEEN 0 AND 30`),
  ],
);

export const footballDataCacheTable = pgTable(
  "football_data_cache",
  {
    cacheKey: text("cache_key").primaryKey(),
    category: text("category").notNull(),
    payload: jsonb("payload").$type<unknown>().notNull(),
    fetchedAt: timestamp("fetched_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (table) => [index("football_data_cache_expiry_idx").on(table.expiresAt)],
);

export const footballStreamDomainsTable = pgTable(
  "football_stream_domains",
  {
    hostname: text("hostname").primaryKey(),
    approvedBy: integer("approved_by").references(() => usersTable.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
);

export const footballStreamsTable = pgTable(
  "football_streams",
  {
    id: serial("id").primaryKey(),
    fixtureId: integer("fixture_id").notNull().unique("football_streams_fixture_id_unique"),
    competitionId: integer("competition_id").notNull(),
    sourceName: text("source_name").notNull(),
    pageUrl: text("page_url").notNull(),
    embedUrl: text("embed_url"),
    integrationType: text("integration_type").notNull().default("external"),
    status: text("status").notNull().default("disabled"),
    startTime: timestamp("start_time").notNull(),
    endTime: timestamp("end_time").notNull(),
    createdBy: integer("created_by").references(() => usersTable.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check("football_streams_integration_type_check", sql`${table.integrationType} IN ('embed', 'external')`),
    check("football_streams_status_check", sql`${table.status} IN ('active', 'disabled')`),
    check("football_streams_time_range_check", sql`${table.endTime} > ${table.startTime}`),
    index("football_streams_status_time_idx").on(table.status, table.startTime, table.endTime),
  ],
);

export const footballFavoritesTable = pgTable(
  "football_favorites",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id").notNull(),
    displayName: text("display_name").notNull(),
    country: text("country"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    check("football_favorite_type_check", sql`${table.entityType} IN ('team', 'league', 'fixture', 'hidden_league')`),
    uniqueIndex("football_favorites_user_entity_unique").on(table.userId, table.entityType, table.entityId),
    index("football_favorites_entity_idx").on(table.entityType, table.entityId),
  ],
);

export const footballUserPreferencesTable = pgTable(
  "football_user_preferences",
  {
    userId: integer("user_id").primaryKey().references(() => usersTable.id, { onDelete: "cascade" }),
    pushNotificationsEnabled: boolean("push_notifications_enabled").notNull().default(false),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
);

export const footballNotifiedEventsTable = pgTable(
  "football_notified_events",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    dedupeKey: text("dedupe_key").notNull(),
    fixtureId: integer("fixture_id").notNull(),
    eventType: text("event_type").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("football_notified_events_user_dedupe_unique").on(table.userId, table.dedupeKey),
    index("football_notified_events_created_idx").on(table.createdAt),
  ],
);

export const footballSyncFixturesTable = pgTable("football_sync_fixtures", {
  fixtureId: integer("fixture_id").primaryKey(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const footballApiUsageTable = pgTable(
  "football_api_usage",
  {
    day: date("day").notNull(),
    route: text("route").notNull(),
    requestCount: integer("request_count").notNull().default(0),
    errorCount: integer("error_count").notNull().default(0),
    providerQuotaCurrent: integer("provider_quota_current"),
    providerQuotaLimit: integer("provider_quota_limit"),
    lastStatusCode: integer("last_status_code"),
    lastRequestAt: timestamp("last_request_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.day, table.route], name: "football_api_usage_day_route_pk" }),
  ],
);

export const footballApiErrorsTable = pgTable(
  "football_api_errors",
  {
    id: serial("id").primaryKey(),
    route: text("route").notNull(),
    statusCode: integer("status_code"),
    message: text("message").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("football_api_errors_created_idx").on(table.createdAt)],
);
