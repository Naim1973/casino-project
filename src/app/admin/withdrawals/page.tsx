import { requireAdmin, csrfFor } from "@/lib/auth";
import { pendingWithdrawals } from "@/lib/admin";
import { getWalletSettings } from "@/lib/config";
import { q, num } from "@/lib/db";
import { fmt, shortDate } from "@/lib/format";
import { WithdrawalActions } from "@/components/AdminActions";

export default async function AdminWithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const admin = await requireAdmin();
  const { ok } = await searchParams;
  const withdrawals = await pendingWithdrawals();
  const wallet = await getWalletSettings();
  const handled = await q(
    `SELECT w.id, w.amount, w.status, w.note, w.decided_at, u.username
     FROM withdrawals w JOIN users u ON u.id = w.user_id
     WHERE w.status <> 'pending' ORDER BY w.decided_at DESC NULLS LAST LIMIT 12`,
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Withdrawals queue</p>
        <h2 className="display mt-1 text-xl text-parchment">Send gold, then mark paid</h2>
        <p className="mt-1 text-xs text-muted">
          Gold is already held in suspense when the request arrives. Mark paid only after the in-game transfer is sent;
          rejecting refunds the player in full.
        </p>
      </div>

      {ok && (
        <div className="rounded-lg border border-teal/40 bg-teal/8 px-4 py-3 text-sm text-[#8fe0d5]" role="status">
          {ok}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-line/70 px-4 py-3 border-b">
          <h3 className="display text-sm text-parchment">Pending ({withdrawals.length})</h3>
          <span className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">
            manual review from {fmt(wallet.withdrawalReviewThreshold)} · daily cap {fmt(wallet.maxWithdrawalPerDay)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th className="text-right">Amount</th>
                <th>Destination</th>
                <th className="text-right">Balance</th>
                <th>Flag</th>
                <th className="text-right">Age</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {withdrawals.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-muted">
                    Nothing pending.
                  </td>
                </tr>
              )}
              {withdrawals.map((w) => (
                <tr key={w.id}>
                  <td className="num text-muted">{w.id}</td>
                  <td className="text-parchment">{w.username}</td>
                  <td className="num text-right text-gold-bright">{fmt(w.amount)}</td>
                  <td className="text-[0.75rem] text-muted">{w.destination ?? "—"}</td>
                  <td className="num text-right text-muted">{fmt(w.balance)}</td>
                  <td>
                    {w.amount >= wallet.withdrawalReviewThreshold ? (
                      <span className="badge badge-rose">review</span>
                    ) : (
                      <span className="badge">standard</span>
                    )}
                  </td>
                  <td className="text-right text-[0.7rem] text-muted">{shortDate(w.createdAt)}</td>
                  <td>
                    <WithdrawalActions id={w.id} csrf={csrfFor(admin)} />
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
                <th>Status</th>
                <th>Note</th>
                <th className="text-right">Decided</th>
              </tr>
            </thead>
            <tbody>
              {handled.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted">
                    No history yet.
                  </td>
                </tr>
              )}
              {handled.map((w) => (
                <tr key={String(w.id)}>
                  <td className="num text-muted">{String(w.id)}</td>
                  <td className="text-parchment">{String(w.username)}</td>
                  <td className="num text-right text-gold-bright">{fmt(num(w.amount))}</td>
                  <td>
                    <span className={`badge ${w.status === "paid" ? "badge-teal" : "badge-rose"}`}>{String(w.status)}</span>
                  </td>
                  <td className="text-[0.72rem] text-muted">{w.note ? String(w.note) : "—"}</td>
                  <td className="text-right text-[0.7rem] text-muted">
                    {w.decided_at ? shortDate(String(w.decided_at)) : "—"}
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
