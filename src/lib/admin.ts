import { num, q, q1 } from "./db";

export type Metrics = {
  totalWagered: number;
  totalPayout: number;
  ggr: number;
  liabilities: number;
  held: number;
  players: number;
  pendingDeposits: number;
  pendingDepositsAmount: number;
  pendingWithdrawals: number;
  pendingWithdrawalsAmount: number;
  wagered24h: number;
  activeBets: number;
  ledger: { balanced: boolean; entries: number; sum: number; mismatch: number };
};

export async function getMetrics(): Promise<Metrics> {
  const row = await q1(
    `SELECT
       (SELECT COALESCE(SUM(bet), 0) FROM bets) AS wagered,
       (SELECT COALESCE(SUM(payout), 0) FROM bets) AS payout,
       (SELECT COALESCE(SUM(balance), 0) FROM users WHERE role = 'player') AS liabilities,
       (SELECT COUNT(*) FROM users WHERE role = 'player') AS players,
       (SELECT COUNT(*) FROM deposits WHERE status = 'pending') AS dep_count,
       (SELECT COALESCE(SUM(amount), 0) FROM deposits WHERE status = 'pending') AS dep_amount,
       (SELECT COUNT(*) FROM withdrawals WHERE status = 'pending') AS wd_count,
       (SELECT COALESCE(SUM(amount), 0) FROM withdrawals WHERE status = 'pending') AS wd_amount,
       (SELECT COALESCE(SUM(bet), 0) FROM bets WHERE created_at > now() - interval '24 hours') AS wagered_24h,
       (SELECT COALESCE(SUM(stake), 0) FROM coinflip_rounds WHERE status = 'active') AS active_stakes,
       (SELECT COALESCE(SUM(bet), 0) FROM highlow_rounds WHERE status = 'open') AS active_cards,
       (SELECT COALESCE(SUM(amount), 0) FROM withdrawals WHERE status = 'pending') AS held`,
  );
  const ledger = await q1(`SELECT COALESCE(SUM(delta), 0) AS total, COUNT(*) AS entries FROM ledger_entries`);
  const mismatch = await q1(
    `SELECT COUNT(*) AS n FROM users u
     WHERE u.balance <> COALESCE((SELECT SUM(delta) FROM ledger_entries e WHERE e.account = 'player:' || u.id), 0)`,
  );
  const wagered = num(row?.wagered) + num(row?.active_stakes) + num(row?.active_cards);
  const payout = num(row?.payout);
  return {
    totalWagered: wagered,
    totalPayout: payout,
    ggr: wagered - payout,
    liabilities: num(row?.liabilities),
    held: num(row?.held),
    players: num(row?.players),
    pendingDeposits: num(row?.dep_count),
    pendingDepositsAmount: num(row?.dep_amount),
    pendingWithdrawals: num(row?.wd_count),
    pendingWithdrawalsAmount: num(row?.wd_amount),
    wagered24h: num(row?.wagered_24h),
    activeBets: num(row?.active_stakes) + num(row?.active_cards),
    ledger: {
      balanced: num(ledger?.total) === 0,
      entries: num(ledger?.entries),
      sum: num(ledger?.total),
      mismatch: num(mismatch?.n),
    },
  };
}

export type PendingDeposit = {
  id: number;
  username: string;
  userId: number;
  amount: number;
  reference: string;
  createdAt: string;
  balance: number;
};

export async function pendingDeposits(): Promise<PendingDeposit[]> {
  const rows = await q(
    `SELECT d.id, d.amount, d.reference, d.created_at, u.username, u.id AS user_id, u.balance
     FROM deposits d JOIN users u ON u.id = d.user_id
     WHERE d.status = 'pending' ORDER BY d.created_at ASC LIMIT 100`,
  );
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
  return rows.map((r) => ({
    id: num(r.id),
    username: String(r.username),
    userId: num(r.user_id),
    amount: num(r.amount),
    reference: String(r.reference),
    createdAt: iso(r.created_at),
    balance: num(r.balance),
  }));
}

export type PendingWithdrawal = {
  id: number;
  username: string;
  userId: number;
  amount: number;
  destination: string | null;
  createdAt: string;
  balance: number;
  username18: string;
};

export async function pendingWithdrawals(): Promise<PendingWithdrawal[]> {
  const rows = await q(
    `SELECT w.id, w.amount, w.destination, w.created_at, u.username, u.id AS user_id, u.balance
     FROM withdrawals w JOIN users u ON u.id = w.user_id
     WHERE w.status = 'pending' ORDER BY w.created_at ASC LIMIT 100`,
  );
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
  return rows.map((r) => ({
    id: num(r.id),
    username: String(r.username),
    userId: num(r.user_id),
    amount: num(r.amount),
    destination: r.destination ? String(r.destination) : null,
    createdAt: iso(r.created_at),
    balance: num(r.balance),
    username18: String(r.username),
  }));
}

export type PlayerRow = {
  id: number;
  username: string;
  status: string;
  balance: number;
  role: string;
  wagered: number;
  deposited: number;
  createdAt: string;
  lastLogin: string | null;
  selfExcludedUntil: string | null;
};

export async function listPlayers(search: string): Promise<PlayerRow[]> {
  const params: unknown[] = [];
  let where = "";
  if (search) {
    params.push(`%${search.toLowerCase()}%`);
    where = `WHERE u.username_lower LIKE $1`;
  }
  const rows = await q(
    `SELECT u.id, u.username, u.status, u.balance, u.role, u.created_at, u.last_login_at, u.self_exclusion_until,
            COALESCE((SELECT SUM(bet) FROM bets b WHERE b.user_id = u.id), 0) AS wagered,
            COALESCE((SELECT SUM(amount) FROM deposits d WHERE d.user_id = u.id AND d.status = 'approved'), 0) AS deposited
     FROM users u ${where}
     ORDER BY u.created_at DESC LIMIT 200`,
    params,
  );
  const iso = (v: unknown) => (v ? (v instanceof Date ? v.toISOString() : String(v)) : null);
  return rows.map((r) => ({
    id: num(r.id),
    username: String(r.username),
    status: String(r.status),
    balance: num(r.balance),
    role: String(r.role),
    wagered: num(r.wagered),
    deposited: num(r.deposited),
    createdAt: iso(r.created_at) ?? "",
    lastLogin: iso(r.last_login_at),
    selfExcludedUntil: iso(r.self_exclusion_until),
  }));
}

export type LedgerRow = {
  entryId: number;
  txId: number;
  kind: string;
  account: string;
  username: string | null;
  delta: number;
  memo: string | null;
  createdAt: string;
};

export async function searchLedger(opts: {
  username?: string;
  kind?: string;
  min?: number;
  max?: number;
}): Promise<LedgerRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (opts.username) {
    params.push(`%${opts.username.toLowerCase()}%`);
    conditions.push(`u.username_lower LIKE $${params.length}`);
  }
  if (opts.kind) {
    params.push(opts.kind);
    conditions.push(`t.kind = $${params.length}`);
  }
  if (Number.isFinite(opts.min)) {
    params.push(opts.min);
    conditions.push(`ABS(e.delta) >= $${params.length}`);
  }
  if (Number.isFinite(opts.max)) {
    params.push(opts.max);
    conditions.push(`ABS(e.delta) <= $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = await q(
    `SELECT e.id, e.tx_id, e.account, e.delta, t.kind, t.memo, t.created_at, u.username
     FROM ledger_entries e
     JOIN ledger_transactions t ON t.id = e.tx_id
     LEFT JOIN users u ON u.id = t.user_id
     ${where}
     ORDER BY e.id DESC LIMIT 200`,
    params,
  );
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
  return rows.map((r) => ({
    entryId: num(r.id),
    txId: num(r.tx_id),
    account: String(r.account),
    delta: num(r.delta),
    kind: String(r.kind),
    memo: r.memo ? String(r.memo) : null,
    createdAt: iso(r.created_at),
    username: r.username ? String(r.username) : null,
  }));
}

export type AuditRow = {
  id: number;
  game: string;
  actor: string;
  summary: string;
  before: unknown;
  after: unknown;
  createdAt: string;
};

export async function recentOddsAudit(limit = 40): Promise<AuditRow[]> {
  const rows = await q(
    `SELECT id, game, actor, summary, before, after, created_at FROM odds_audit ORDER BY id DESC LIMIT $1`,
    [limit],
  );
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
  return rows.map((r) => ({
    id: num(r.id),
    game: String(r.game),
    actor: String(r.actor),
    summary: String(r.summary),
    before: r.before,
    after: r.after,
    createdAt: iso(r.created_at),
  }));
}

export async function recentLedgerTransactions(limit = 12) {
  return q(
    `SELECT t.id, t.kind, t.memo, t.created_at, u.username
     FROM ledger_transactions t LEFT JOIN users u ON u.id = t.user_id
     ORDER BY t.id DESC LIMIT $1`,
    [limit],
  );
}
