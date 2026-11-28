import type { Queryable } from "./db";
import { num, q1 } from "./db";

export const HOUSE = "house";
export const playerAccount = (userId: number) => `player:${userId}`;
export const holdAccount = (withdrawalId: number) => `hold:${withdrawalId}`;

export type Entry = { account: string; delta: number };

export type PostLedgerOptions = {
  kind: "deposit" | "withdrawal" | "withdrawal_hold" | "withdrawal_refund" | "bet" | "win" | "stake" | "payout" | "adjustment";
  userId?: number;
  memo?: string;
  meta?: Record<string, unknown>;
  entries: Entry[];
};

/**
 * Writes one immutable double-entry transaction. The entries must sum to zero;
 * every gold movement is mirrored between an account and its counterpart.
 * Returns the transaction id.
 */
export async function postLedger(tx: Queryable, opts: PostLedgerOptions): Promise<number> {
  const entries = opts.entries.filter((e) => e.delta !== 0);
  const total = entries.reduce((sum, e) => sum + e.delta, 0);
  if (total !== 0) throw new Error(`Ledger imbalance: entries sum to ${total}`);
  if (entries.some((e) => !Number.isSafeInteger(e.delta))) throw new Error("Ledger amounts must be integers.");
  if (entries.length < 2) throw new Error("A ledger transaction needs at least two entries.");

  const inserted = await tx.query(
    `INSERT INTO ledger_transactions (kind, user_id, memo, meta)
     VALUES ($1, $2, $3, $4::jsonb) RETURNING id`,
    [opts.kind, opts.userId ?? null, opts.memo ?? null, JSON.stringify(opts.meta ?? {})],
  );
  const txId = num(inserted.rows[0]?.id);

  const rows: string[] = [];
  const finalParams: unknown[] = [txId];
  entries.forEach((entry, i) => {
    rows.push(`($1, $${i * 2 + 2}, $${i * 2 + 3})`);
    finalParams.push(entry.account, entry.delta);
  });
  await tx.query(`INSERT INTO ledger_entries (tx_id, account, delta) VALUES ${rows.join(", ")}`, finalParams);

  for (const entry of entries) {
    if (!entry.account.startsWith("player:")) continue;
    const userId = Number(entry.account.slice("player:".length));
    const updated = await tx.query(
      `UPDATE users SET balance = balance + $2 WHERE id = $1 AND balance + $2 >= 0 RETURNING balance`,
      [userId, entry.delta],
    );
    if (updated.rows.length === 0) throw new Error("Insufficient balance.");
  }

  return txId;
}

export async function balanceOf(tx: Queryable, userId: number): Promise<number> {
  const res = await tx.query(`SELECT balance FROM users WHERE id = $1`, [userId]);
  return num(res.rows[0]?.balance);
}

export async function ledgerIntegrity(): Promise<{ balanced: boolean; entries: number; sum: number; mismatch: number }> {
  const sumRow = await q1(`SELECT COALESCE(SUM(delta), 0) AS total, COUNT(*) AS entries FROM ledger_entries`);
  const mismatch = await q1(
    `SELECT COUNT(*) AS n FROM users u
     WHERE u.balance <> COALESCE((SELECT SUM(delta) FROM ledger_entries e WHERE e.account = 'player:' || u.id), 0)`,
  );
  const total = num(sumRow?.total);
  return {
    balanced: total === 0,
    entries: num(sumRow?.entries),
    sum: total,
    mismatch: num(mismatch?.n),
  };
}
