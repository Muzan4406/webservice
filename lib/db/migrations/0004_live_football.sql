-- Shared API-Football cache, provider controls, user favorites and push dedupe.
-- API credentials remain in the runtime environment; never store them in PostgreSQL.

CREATE TABLE IF NOT EXISTS football_provider_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  provider text NOT NULL DEFAULT 'api-football-v3',
  base_url text NOT NULL DEFAULT 'https://v3.football.api-sports.io',
  timezone text NOT NULL DEFAULT 'Africa/Lome',
  live_refresh_seconds integer NOT NULL DEFAULT 45 CHECK (live_refresh_seconds BETWEEN 30 AND 60),
  upcoming_cache_seconds integer NOT NULL DEFAULT 600 CHECK (upcoming_cache_seconds BETWEEN 60 AND 86400),
  finished_cache_hours integer NOT NULL DEFAULT 24 CHECK (finished_cache_hours BETWEEN 1 AND 720),
  request_limit_per_minute integer NOT NULL DEFAULT 10 CHECK (request_limit_per_minute BETWEEN 1 AND 120),
  request_limit_per_day integer NOT NULL DEFAULT 0 CHECK (request_limit_per_day >= 0),
  max_event_fixtures_per_cycle integer NOT NULL DEFAULT 2 CHECK (max_event_fixtures_per_cycle BETWEEN 0 AND 30),
  featured_league_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_provider_check_at timestamp,
  last_provider_status text,
  provider_quota_current integer,
  provider_quota_limit integer,
  last_success_at timestamp,
  last_error text,
  last_error_at timestamp,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS football_data_cache (
  cache_key text PRIMARY KEY,
  category text NOT NULL,
  payload jsonb NOT NULL,
  fetched_at timestamp NOT NULL DEFAULT now(),
  expires_at timestamp NOT NULL
);
CREATE INDEX IF NOT EXISTS football_data_cache_expiry_idx ON football_data_cache (expires_at);

CREATE TABLE IF NOT EXISTS football_favorites (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('team', 'league', 'fixture', 'hidden_league')),
  entity_id integer NOT NULL,
  display_name text NOT NULL,
  country text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS football_favorites_user_entity_unique
  ON football_favorites (user_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS football_favorites_entity_idx
  ON football_favorites (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS football_user_preferences (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  push_notifications_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS football_notified_events (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dedupe_key text NOT NULL,
  fixture_id integer NOT NULL,
  event_type text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS football_notified_events_user_dedupe_unique
  ON football_notified_events (user_id, dedupe_key);
CREATE INDEX IF NOT EXISTS football_notified_events_created_idx
  ON football_notified_events (created_at);

CREATE TABLE IF NOT EXISTS football_sync_fixtures (
  fixture_id integer PRIMARY KEY,
  payload jsonb NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS football_api_usage (
  day date NOT NULL,
  route text NOT NULL,
  request_count integer NOT NULL DEFAULT 0,
  error_count integer NOT NULL DEFAULT 0,
  provider_quota_current integer,
  provider_quota_limit integer,
  last_status_code integer,
  last_request_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT football_api_usage_day_route_pk PRIMARY KEY (day, route)
);

CREATE TABLE IF NOT EXISTS football_api_errors (
  id serial PRIMARY KEY,
  route text NOT NULL,
  status_code integer,
  message text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS football_api_errors_created_idx
  ON football_api_errors (created_at);

INSERT INTO football_provider_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
