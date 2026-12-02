ALTER TABLE app_settings
  ADD COLUMN IF NOT EXISTS international_deposit_maintenance boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS international_deposit_maintenance_message text,
  ADD COLUMN IF NOT EXISTS live_scores_maintenance boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS live_scores_maintenance_message text;
