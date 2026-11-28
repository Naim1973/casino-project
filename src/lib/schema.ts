/**
 * Idempotent schema. Applied on boot (and safe to run against a fresh
 * Neon/Supabase database). All gold amounts are integer BIGINT.
 */
export const SCHEMA_SQL = /* sql */ `
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen', 'banned')),
  balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  daily_wager_limit BIGINT NOT NULL DEFAULT 25000,
  self_exclusion_until TIMESTAMPTZ,
  cooldown_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS game_configs (
  game TEXT PRIMARY KEY,
  config JSONB NOT NULL,
  target_rtp NUMERIC(6,2) NOT NULL DEFAULT 95,
  min_bet BIGINT NOT NULL DEFAULT 10,
  max_bet BIGINT NOT NULL DEFAULT 5000,
  max_payout BIGINT NOT NULL DEFAULT 250000,
  daily_wager_limit BIGINT NOT NULL DEFAULT 100000,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS odds_audit (
  id BIGSERIAL PRIMARY KEY,
  game TEXT NOT NULL,
  actor TEXT NOT NULL,
  summary TEXT NOT NULL,
  before JSONB,
  after JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ledger_transactions (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  user_id BIGINT,
  memo TEXT,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ledger_tx_user_idx ON ledger_transactions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id BIGSERIAL PRIMARY KEY,
  tx_id BIGINT NOT NULL REFERENCES ledger_transactions(id),
  account TEXT NOT NULL,
  delta BIGINT NOT NULL CHECK (delta <> 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ledger_entries_account_idx ON ledger_entries(account, id);
CREATE INDEX IF NOT EXISTS ledger_entries_tx_idx ON ledger_entries(tx_id);

-- Ledger rows are append-only. The database refuses edits and deletes.
CREATE OR REPLACE FUNCTION cc_forbid_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger is append-only: % on % rejected', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ledger_tx_no_update ON ledger_transactions;
CREATE TRIGGER ledger_tx_no_update BEFORE UPDATE OR DELETE ON ledger_transactions
  FOR EACH ROW EXECUTE FUNCTION cc_forbid_mutation();

DROP TRIGGER IF EXISTS ledger_entries_no_update ON ledger_entries;
CREATE TRIGGER ledger_entries_no_update BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION cc_forbid_mutation();

CREATE TABLE IF NOT EXISTS bets (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  game TEXT NOT NULL,
  bet BIGINT NOT NULL CHECK (bet > 0),
  payout BIGINT NOT NULL DEFAULT 0 CHECK (payout >= 0),
  outcome JSONB NOT NULL,
  server_seed_hash TEXT NOT NULL,
  client_seed TEXT NOT NULL,
  nonce INT NOT NULL,
  config_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bets_user_idx ON bets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bets_created_idx ON bets(created_at DESC);

CREATE TABLE IF NOT EXISTS deposits (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  amount BIGINT NOT NULL CHECK (amount > 0),
  reference TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS deposits_reference_idx ON deposits(lower(reference));
CREATE INDEX IF NOT EXISTS deposits_status_idx ON deposits(status, created_at DESC);

CREATE TABLE IF NOT EXISTS withdrawals (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  amount BIGINT NOT NULL CHECK (amount > 0),
  destination TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'rejected')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by TEXT
);
CREATE INDEX IF NOT EXISTS withdrawals_status_idx ON withdrawals(status, created_at DESC);

CREATE TABLE IF NOT EXISTS player_seeds (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  server_seed TEXT NOT NULL,
  server_seed_hash TEXT NOT NULL,
  client_seed TEXT NOT NULL DEFAULT 'crown-and-coin',
  nonce INT NOT NULL DEFAULT 0,
  previous_server_seed TEXT,
  previous_hash TEXT,
  rotated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS coinflip_rounds (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  stake BIGINT NOT NULL CHECK (stake > 0),
  steps INT NOT NULL DEFAULT 0,
  multiplier NUMERIC(12,4) NOT NULL DEFAULT 1,
  potential BIGINT NOT NULL DEFAULT 0,
  flips JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cashed', 'lost')),
  server_seed_hash TEXT NOT NULL,
  client_seed TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS coinflip_user_idx ON coinflip_rounds(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS highlow_rounds (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  bet BIGINT NOT NULL CHECK (bet > 0),
  card INT NOT NULL,
  suit INT NOT NULL DEFAULT 0,
  next_card INT,
  next_suit INT,
  choice TEXT,
  multiplier NUMERIC(10,4) NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost')),
  server_seed_hash TEXT NOT NULL,
  client_seed TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS highlow_user_idx ON highlow_rounds(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  count INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  detail JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log(created_at DESC);
`;
