import test from "node:test";
import assert from "node:assert/strict";

// Isolated embedded database for this test process.
process.env.PGLITE_DIR = `.data/test-ledger-${process.pid}`;
process.env.SESSION_SECRET = "test-secret-for-ledger-suite";
process.env.ADMIN_PASSWORD = "test-operator-password";
process.env.NODE_ENV = "test";

const { q, q1, withTx } = await import("../src/lib/db.ts");
const { postLedger, balanceOf, ledgerIntegrity, HOUSE, playerAccount, holdAccount } = await import(
  "../src/lib/ledger.ts"
);

const suffix = `${Date.now()}${process.pid}`;

async function createUser(name) {
  const row = await q1(
    `INSERT INTO users (username, username_lower, password_hash)
     VALUES ($1, $2, 'not-a-real-hash') RETURNING id`,
    [name, name.toLowerCase()],
  );
  return Number(row.id);
}

const ledgerSum = async () => Number((await q1(`SELECT COALESCE(SUM(delta), 0) AS total FROM ledger_entries`)).total);
const entryCount = async () => Number((await q1(`SELECT COUNT(*)::int AS n FROM ledger_entries`)).n);

test("ledger: schema boots and the journal balances", async () => {
  const player = await createUser(`LedgerA_${suffix}`);
  const integrity = await ledgerIntegrity();
  assert.equal(integrity.balanced, true);
  assert.equal(integrity.mismatch, 0);

  await withTx((tx) =>
    postLedger(tx, {
      kind: "deposit",
      userId: player,
      memo: "test deposit",
      entries: [
        { account: HOUSE, delta: -5000 },
        { account: playerAccount(player), delta: 5000 },
      ],
    }),
  );
  assert.equal(await withTx((tx) => balanceOf(tx, player)), 5000);
  assert.equal(await ledgerSum(), 0);

  // A bet with a win: four entries, still balanced, cached balance updated.
  await withTx((tx) =>
    postLedger(tx, {
      kind: "bet",
      userId: player,
      entries: [
        { account: playerAccount(player), delta: -500 },
        { account: HOUSE, delta: 500 },
        { account: playerAccount(player), delta: 1200 },
        { account: HOUSE, delta: -1200 },
      ],
    }),
  );
  assert.equal(await withTx((tx) => balanceOf(tx, player)), 5700);
  assert.equal(await ledgerSum(), 0);
});

test("ledger: withdrawal holds, paid and refunded paths reconcile", async () => {
  const player = await createUser(`LedgerB_${suffix}`);
  await withTx((tx) =>
    postLedger(tx, {
      kind: "deposit",
      userId: player,
      entries: [
        { account: HOUSE, delta: -5000 },
        { account: playerAccount(player), delta: 5000 },
      ],
    }),
  );

  const held = await q1(
    `INSERT INTO withdrawals (user_id, amount, status) VALUES ($1, 2000, 'pending') RETURNING id`,
    [player],
  );
  const withdrawalId = Number(held.id);
  await withTx((tx) =>
    postLedger(tx, {
      kind: "withdrawal_hold",
      userId: player,
      entries: [
        { account: playerAccount(player), delta: -2000 },
        { account: holdAccount(withdrawalId), delta: 2000 },
      ],
    }),
  );
  assert.equal(await withTx((tx) => balanceOf(tx, player)), 3000);

  await withTx((tx) =>
    postLedger(tx, {
      kind: "withdrawal",
      userId: player,
      entries: [
        { account: holdAccount(withdrawalId), delta: -2000 },
        { account: HOUSE, delta: 2000 },
      ],
    }),
  );
  assert.equal(await withTx((tx) => balanceOf(tx, player)), 3000);
  assert.equal(await ledgerSum(), 0);

  // Rejected withdrawal is refunded from the hold account.
  const refundHold = await q1(
    `INSERT INTO withdrawals (user_id, amount, status) VALUES ($1, 1000, 'pending') RETURNING id`,
    [player],
  );
  const refundId = Number(refundHold.id);
  await withTx((tx) =>
    postLedger(tx, {
      kind: "withdrawal_hold",
      userId: player,
      entries: [
        { account: playerAccount(player), delta: -1000 },
        { account: holdAccount(refundId), delta: 1000 },
      ],
    }),
  );
  await withTx((tx) =>
    postLedger(tx, {
      kind: "withdrawal_refund",
      userId: player,
      entries: [
        { account: holdAccount(refundId), delta: -1000 },
        { account: playerAccount(player), delta: 1000 },
      ],
    }),
  );
  assert.equal(await withTx((tx) => balanceOf(tx, player)), 3000);
  assert.equal(await ledgerSum(), 0);

  const integrity = await ledgerIntegrity();
  assert.equal(integrity.balanced, true);
  assert.equal(integrity.mismatch, 0);
});

test("ledger: ledger rows cannot be mutated", async () => {
  await assert.rejects(
    () => q(`UPDATE ledger_entries SET delta = delta + 1 WHERE id = (SELECT MIN(id) FROM ledger_entries)`),
    /append-only/,
  );
  await assert.rejects(
    () => q(`DELETE FROM ledger_transactions WHERE id = (SELECT MIN(id) FROM ledger_transactions)`),
    /append-only/,
  );
});

test("ledger: overdrafts roll back completely", async () => {
  const player = await createUser(`LedgerC_${suffix}`);
  const before = await withTx((tx) => balanceOf(tx, player));
  const count = await entryCount();
  await assert.rejects(
    () =>
      withTx((tx) =>
        postLedger(tx, {
          kind: "adjustment",
          userId: player,
          entries: [
            { account: playerAccount(player), delta: -999999999 },
            { account: HOUSE, delta: 999999999 },
          ],
        }),
      ),
    /Insufficient balance/,
  );
  assert.equal(await withTx((tx) => balanceOf(tx, player)), before);
  assert.equal(await entryCount(), count, "failed transaction should not leave ledger rows");

  await assert.rejects(
    () =>
      withTx((tx) =>
        postLedger(tx, {
          kind: "adjustment",
          entries: [
            { account: HOUSE, delta: -10 },
            { account: playerAccount(player), delta: 5 },
          ],
        }),
      ),
    /imbalance/,
  );
});
