-- Permanent referral points and 1xBet point-redemption requests.
-- Existing users.referred_by_id remains the canonical referral relationship.
-- The legacy contests table and its rows are intentionally left untouched.

CREATE TABLE IF NOT EXISTS referral_balances (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  available integer NOT NULL DEFAULT 0 CHECK (available >= 0),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  used integer NOT NULL DEFAULT 0 CHECK (used >= 0),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS point_deposit_requests (
  id serial PRIMARY KEY,
  reference text NOT NULL UNIQUE,
  client_request_id text NOT NULL,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  one_xbet_account_id text NOT NULL,
  points integer NOT NULL CHECK (points >= 500 AND points % 500 = 0),
  amount integer NOT NULL CHECK (amount = points),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'approved', 'completed', 'rejected')),
  rejection_reason text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  completed_at timestamp,
  UNIQUE (user_id, client_request_id)
);
CREATE INDEX IF NOT EXISTS point_deposit_requests_status_created_idx
  ON point_deposit_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS point_deposit_requests_user_created_idx
  ON point_deposit_requests (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS referral_points_ledger (
  id serial PRIMARY KEY,
  referrer_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  referred_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  deposit_id integer REFERENCES deposits(id) ON DELETE RESTRICT,
  request_id integer REFERENCES point_deposit_requests(id) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK (event_type IN ('commission', 'reserve', 'release', 'spend', 'adjustment')),
  available_delta integer NOT NULL DEFAULT 0,
  reserved_delta integer NOT NULL DEFAULT 0,
  used_delta integer NOT NULL DEFAULT 0,
  deposit_amount numeric(12, 2),
  reference text,
  admin_id integer REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  created_at timestamp NOT NULL DEFAULT now(),
  CHECK (available_delta <> 0 OR reserved_delta <> 0 OR used_delta <> 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS referral_points_commission_deposit_unique
  ON referral_points_ledger (deposit_id)
  WHERE deposit_id IS NOT NULL AND event_type = 'commission';
CREATE UNIQUE INDEX IF NOT EXISTS referral_points_request_event_unique
  ON referral_points_ledger (request_id, event_type)
  WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS referral_points_referrer_created_idx
  ON referral_points_ledger (referrer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS point_deposit_request_events (
  id serial PRIMARY KEY,
  request_id integer NOT NULL REFERENCES point_deposit_requests(id) ON DELETE RESTRICT,
  from_status text,
  to_status text NOT NULL
    CHECK (to_status IN ('pending', 'processing', 'approved', 'completed', 'rejected')),
  actor_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  note text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS point_deposit_request_events_request_idx
  ON point_deposit_request_events (request_id, created_at);

-- Rebuild the cached balance from the immutable ledger. This is a no-op on the
-- first install and can be reused as a repair query if the cache ever diverges.
INSERT INTO referral_balances (user_id, available, reserved, used, updated_at)
SELECT
  referrer_id,
  sum(available_delta),
  sum(reserved_delta),
  sum(used_delta),
  now()
FROM referral_points_ledger
GROUP BY referrer_id
ON CONFLICT (user_id) DO UPDATE SET
  available = EXCLUDED.available,
  reserved = EXCLUDED.reserved,
  used = EXCLUDED.used,
  updated_at = EXCLUDED.updated_at;
