import { requireAdmin, csrfFor } from "@/lib/auth";
import { pendingDeposits } from "@/lib/admin";
import { getWalletSettings } from "@/lib/config";
import { q, num } from "@/lib/db";
import { fmt, shortDate } from "@/lib/format";
import { DepositActions } from "@/components/AdminActions";

export default async function AdminDepositsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const admin = await requireAdmin();
  const { ok } = await searchParams;
  const deposits = await pendingDeposits();
  const wallet = await getWalletSettings();
  const handled = await q(
    `SELECT d.id, d.amount, d.reference, d.status, d.note, d.decided_at, u.username
     FROM deposits d JOIN users u ON u.id = d.user_id
     WHERE d.status <> 'pending' ORDER BY d.decided_at DESC NULLS LAST LIMIT 12`,
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Deposits queue</p>
        <h2 className="display mt-1 text-xl text-parchment">Match in-game transfers</h2>
        <p className="mt-1 text-xs text-muted">
          Approving credits the player and writes a double-entry ledger transaction. Reject anything you cannot match to
          a transfer from the exact username. References are unique.
        </p>
      </div>

      {ok && (
        <div className="rounded-lg border border-teal/40 bg-teal/8 px-4 py-3 text-sm text-[#8fe0d5]" role="status">
          {ok}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
          <h3 className="display text-sm text-parchment">Pending ({deposits.length})</h3>
          <span className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">
            review threshold for withdrawals {fmt(wallet.withdrawalReviewThreshold)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th className="text-right">Amount</th>
                <th>Reference</th>
                <th className="text-right">Current balance</th>
                <th className="text-right">Age</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {deposits.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-muted">
                    Nothing pending.
                  </td>
                </tr>
              )}
              {deposits.map((d) => (
                <tr key={d.id}>
                  <td className="num text-muted">{d.id}</td>
                  <td className="text-parchment">{d.username}</td>
                  <td className="num text-right text-gold-bright">{fmt(d.amount)}</td>
                  <td className="font-mono text-[0.72rem] text-parchment">{d.reference}</td>
                  <td className="num text-right text-muted">{fmt(d.balance)}</td>
                  <td className="text-right text-[0.7rem] text-muted">{shortDate(d.createdAt)}</td>
                  <td>
                    <DepositActions id={d.id} csrf={csrfFor(admin)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-line/70 px-4 py-3">
          <h3 className="display text-sm text-parchment">Recently handled</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th className="text-right">Amount</th>
                <th>Reference</th>
                <th>Status</th>
                <th>Note</th>
                <th className="text-right">Decided</th>
              </tr>
            </thead>
            <tbody>
              {handled.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-muted">
                    No history yet.
                  </td>
                </tr>
              )}
              {handled.map((d) => (
                <tr key={String(d.id)}>
                  <td className="num text-muted">{String(d.id)}</td>
                  <td className="text-parchment">{String(d.username)}</td>
                  <td className="num text-right text-gold-bright">{fmt(num(d.amount))}</td>
                  <td className="font-mono text-[0.7rem] text-muted">{String(d.reference)}</td>
                  <td>
                    <span className={`badge ${d.status === "approved" ? "badge-teal" : "badge-rose"}`}>
                      {String(d.status)}
                    </span>
                  </td>
                  <td className="text-[0.72rem] text-muted">{d.note ? String(d.note) : "—"}</td>
                  <td className="text-right text-[0.7rem] text-muted">
                    {d.decided_at ? shortDate(String(d.decided_at)) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
