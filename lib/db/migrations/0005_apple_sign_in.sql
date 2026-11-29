-- Apple identity is stored separately from Google identity.
-- Existing accounts remain unchanged; Apple IDs are nullable for password and Google users.
ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_id text;
CREATE UNIQUE INDEX IF NOT EXISTS users_apple_id_unique ON users (apple_id);
