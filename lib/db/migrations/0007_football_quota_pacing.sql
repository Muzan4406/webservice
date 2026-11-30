ALTER TABLE football_provider_settings
  ADD COLUMN IF NOT EXISTS provider_next_request_at timestamp,
  ADD COLUMN IF NOT EXISTS provider_quota_tokens double precision NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS provider_quota_tokens_updated_at timestamp;
