ALTER TABLE withdrawals
  ADD COLUMN IF NOT EXISTS player_id text;
