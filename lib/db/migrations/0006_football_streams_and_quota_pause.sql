ALTER TABLE football_provider_settings
  ADD COLUMN IF NOT EXISTS provider_quota_blocked_until timestamp;

CREATE TABLE IF NOT EXISTS football_stream_domains (
  hostname text PRIMARY KEY,
  approved_by integer REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS football_streams (
  id serial PRIMARY KEY,
  fixture_id integer NOT NULL,
  competition_id integer NOT NULL,
  source_name text NOT NULL,
  page_url text NOT NULL,
  embed_url text,
  integration_type text NOT NULL DEFAULT 'external'
    CHECK (integration_type IN ('embed', 'external')),
  status text NOT NULL DEFAULT 'disabled'
    CHECK (status IN ('active', 'disabled')),
  start_time timestamp NOT NULL,
  end_time timestamp NOT NULL,
  created_by integer REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT football_streams_integration_type_check CHECK (integration_type IN ('embed', 'external')),
  CONSTRAINT football_streams_status_check CHECK (status IN ('active', 'disabled')),
  CONSTRAINT football_streams_time_range_check CHECK (end_time > start_time)
);

CREATE UNIQUE INDEX IF NOT EXISTS football_streams_fixture_id_unique
  ON football_streams (fixture_id);

CREATE INDEX IF NOT EXISTS football_streams_status_time_idx
  ON football_streams (status, start_time, end_time);
