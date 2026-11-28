import Link from "next/link";
import { csrfFor, requireUser } from "@/lib/auth";
import { getWalletSettings } from "@/lib/config";
import { num, q, q1 } from "@/lib/db";
import { ledgerForUser } from "@/lib/play";
import { fmt, shortDate, signed } from "@/lib/format";
import { DepositForm, SafetyForm, SeedForm, WithdrawForm } from "@/components/WalletForms";

function statusBadge(status: string) {
  if (status === "pending") return "badge badge-gold";
  if (status === "approved" || status === "paid") return "badge badge-teal";
  return "badge badge-rose";
}

export default async function WalletPage() {
  const user = await requireUser("/wallet");
  const wallet = await getWalletSettings();
  const deposits = await q(
    `SELECT id, amount, reference, status, note, created_at FROM deposits WHERE user_id = $1 ORDER BY id DESC LIMIT 10`,
    [user.id],
  );
  const withdrawals = await q(
    `SELECT id, amount, status, destination, note, created_at FROM withdrawals WHERE user_id = $1 ORDER BY id DESC LIMIT 10`,
    [user.id],
  );
  const ledger = await ledgerForUser(user.id, 30);
  const seed = await q1(
    `SELECT server_seed_hash, client_seed, nonce, previous_server_seed, previous_hash FROM player_seeds WHERE user_id = $1`,
    [user.id],
  );
  const held = await q1(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM withdrawals WHERE user_id = $1 AND status = 'pending'`,
    [user.id],
  );
  const pendingDeposits = deposits.filter((d) => d.status === "pending").length;
  const pendingWithdrawals = withdrawals.filter((w) => w.status === "pending").length;
  const heldAmount = num(held?.total);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <p className="eyebrow">The treasury</p>
      <h1 className="display mt-2 text-3xl text-parchment">Wallet</h1>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div className="card card-gold p-5">
          <p className="eyebrow">Available gold</p>
          <p className="num display mt-2 text-3xl text-gold-bright">{fmt(user.balance)}</p>
          <p className="mt-1 text-[0.65rem] uppercase tracking-[0.16em] text-muted/70">credited &amp; playable</p>
        </div>
        <div className="card p-5">
          <p className="eyebrow">Held for withdrawal</p>
          <p className="num display mt-2 text-2xl text-parchment">{fmt(heldAmount)}</p>
          <p className="mt-1 text-[0.65rem] uppercase tracking-[0.16em] text-muted/70">
            {pendingWithdrawals} request{pendingWithdrawals === 1 ? "" : "s"} in review
          </p>
        </div>
        <div className="card p-5">
          <p className="eyebrow">Pending deposits</p>
          <p className="num display mt-2 text-2xl text-parchment">{pendingDeposits}</p>
          <p className="mt-1 text-[0.65rem] uppercase tracking-[0.16em] text-muted/70">
            matched by the operator, then credited
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="display text-lg text-parchment">Deposit gold</h2>
            <span className="badge badge-gold">in-game transfer</span>
          </div>
          <div className="mt-4">
            <DepositForm
              csrf={csrfFor(user)}
              min={wallet.minDeposit}
              max={wallet.maxDeposit}
              note={wallet.depositNote}
              operator={wallet.operatorName}
            />
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="display text-lg text-parchment">Withdraw gold</h2>
            <span className="badge">operator sends</span>
          </div>
          <div className="mt-4">
            <WithdrawForm
              csrf={csrfFor(user)}
              min={wallet.minWithdrawal}
              balance={user.balance}
              threshold={wallet.withdrawalReviewThreshold}
              maxPerDay={wallet.maxWithdrawalPerDay}
            />
          </div>
        </div>

        <div className="card p-5">
          <h2 className="display text-lg text-parchment">Provably fair seeds</h2>
          <p className="mt-1 mb-4 text-xs text-muted">
            The server commits to a seed before you play and can only reveal it later.
          </p>
          <SeedForm
            csrf={csrfFor(user)}
            clientSeed={String(seed?.client_seed ?? "")}
            hash={String(seed?.server_seed_hash ?? "")}
            nonce={Number(seed?.nonce ?? 0)}
            previousSeed={seed?.previous_server_seed ? String(seed.previous_server_seed) : null}
            previousHash={seed?.previous_hash ? String(seed.previous_hash) : null}
          />
        </div>

        <div id="responsible" className="card p-5">
          <h2 className="display text-lg text-parchment">Responsible play</h2>
          <p className="mt-1 mb-4 text-xs text-muted">
            Gold only, no cash out. Set limits before the table sets them for you.
          </p>
          <SafetyForm
            csrf={csrfFor(user)}
            excludedUntil={user.selfExclusionUntil}
            cooldownUntil={user.cooldownUntil}
          />
          <div className="mt-4 rounded-md border border-line/80 bg-[#080c15] px-3 py-2 text-[0.7rem] text-muted">
            Personal daily wager cap: <span className="text-parchment">{fmt(user.dailyWagerLimit)} gold</span> (rolling
            24h). Ask the operator to change it.
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line/70 px-5 py-3">
            <h2 className="display text-sm text-parchment">Deposit requests</h2>
            <span className="text-[0.6rem] uppercase tracking-[0.16em] text-muted/70">last 10</span>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Reference</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                  <th className="text-right">When</th>
                </tr>
              </thead>
              <tbody>
                {deposits.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-muted">
                      No deposit requests yet.
                    </td>
                  </tr>
                )}
                {deposits.map((d) => (
                  <tr key={String(d.id)}>
                    <td className="num text-muted">{String(d.id)}</td>
                    <td className="font-mono text-[0.72rem] text-parchment">{String(d.reference)}</td>
                    <td className="num text-right text-gold-bright">{fmt(num(d.amount))}</td>
                    <td>
                      <span className={statusBadge(String(d.status))}>{String(d.status)}</span>
                    </td>
                    <td className="text-right text-[0.72rem] text-muted">{shortDate(String(d.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line/70 px-5 py-3">
            <h2 className="display text-sm text-parchment">Withdrawal requests</h2>
            <span className="text-[0.6rem] uppercase tracking-[0.16em] text-muted/70">last 10</span>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                  <th>Note</th>
                  <th className="text-right">When</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-muted">
                      No withdrawal requests yet.
                    </td>
                  </tr>
                )}
                {withdrawals.map((w) => (
                  <tr key={String(w.id)}>
                    <td className="num text-muted">{String(w.id)}</td>
                    <td className="num text-right text-gold-bright">{fmt(num(w.amount))}</td>
                    <td>
                      <span className={statusBadge(String(w.status))}>{String(w.status)}</span>
                    </td>
                    <td className="text-[0.72rem] text-muted">{w.note ? String(w.note) : "—"}</td>
                    <td className="text-right text-[0.72rem] text-muted">{shortDate(String(w.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card mt-5 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line/70 px-5 py-3">
          <h2 className="display text-sm text-parchment">Ledger</h2>
          <span className="text-[0.6rem] uppercase tracking-[0.16em] text-muted/70">
            immutable · {ledger.length} recent entries
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Memo</th>
                <th className="text-right">Amount</th>
                <th className="text-right">When</th>
              </tr>
            </thead>
            <tbody>
              {ledger.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center text-muted">
                    No movements yet.
                  </td>
                </tr>
              )}
              {ledger.map((entry) => (
                <tr key={entry.id}>
                  <td className="text-parchment">{entry.kind.replace(/_/g, " ")}</td>
                  <td className="text-[0.78rem] text-muted">{entry.memo ?? "—"}</td>
                  <td className={`num text-right ${entry.delta > 0 ? "text-teal" : "text-rose-bright"}`}>
                    {signed(entry.delta)}
                  </td>
                  <td className="text-right text-[0.72rem] text-muted">{shortDate(entry.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-muted">
        Questions about a transfer? <Link href="/help" className="link">Read the deposit guide</Link> and quote your
        reference code.
      </p>
    </div>
  );
}
