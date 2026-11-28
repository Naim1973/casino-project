import Link from "next/link";
import { getMetrics, pendingDeposits, pendingWithdrawals, recentLedgerTransactions } from "@/lib/admin";
import { getAllGameSettings, GAME_KEYS, GAME_META, rtpFor } from "@/lib/config";
import { fmt, pct, shortDate, timeAgo } from "@/lib/format";
import { num } from "@/lib/db";

function Metric({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "gold" | "rose" | "teal";
}) {
  return (
    <div className="card p-4">
      <p className="eyebrow">{label}</p>
      <p
        className={`num display mt-2 text-2xl ${
          tone === "gold" ? "text-gold-bright" : tone === "rose" ? "text-rose-bright" : tone === "teal" ? "text-teal" : "text-parchment"
        }`}
      >
        {value}
      </p>
      {sub && <p className="mt-1 text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">{sub}</p>}
    </div>
  );
}

export default async function AdminDashboard() {
  const [metrics, deposits, withdrawals, txs, settings] = await Promise.all([
    getMetrics(),
    pendingDeposits(),
    pendingWithdrawals(),
    recentLedgerTransactions(10),
    getAllGameSettings(),
  ]);

  return (
    <div className="space-y-5">
      {(!metrics.ledger.balanced || metrics.ledger.mismatch > 0) && (
        <div className="rounded-lg border border-rose/60 bg-rose/10 px-4 py-3 text-sm text-[#e9a1a6]">
          Ledger integrity check failed: sum of entries {fmt(metrics.ledger.sum)}, cached balance mismatches{" "}
          {metrics.ledger.mismatch}. Stop and audit before taking more bets.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Total wagered" value={fmt(metrics.totalWagered)} sub={`${fmt(metrics.wagered24h)} in 24h`} tone="gold" />
        <Metric
          label="House profit (GGR)"
          value={fmt(metrics.ggr)}
          sub={`payouts ${fmt(metrics.totalPayout)}`}
          tone={metrics.ggr >= 0 ? "teal" : "rose"}
        />
        <Metric label="Liabilities" value={fmt(metrics.liabilities)} sub={`${metrics.players} player balances`} tone="rose" />
        <Metric label="Held withdrawals" value={fmt(metrics.held)} sub="awaiting payment" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
            <h2 className="display text-sm text-parchment">Deposits to review</h2>
            <Link href="/admin/deposits" className="text-[0.65rem] uppercase tracking-[0.14em] text-gold-bright hover:underline">
              {metrics.pendingDeposits} pending · {fmt(metrics.pendingDepositsAmount)} gold
            </Link>
          </div>
          {deposits.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted">Queue is clear.</p>
          ) : (
            <table className="table">
              <tbody>
                {deposits.slice(0, 4).map((d) => (
                  <tr key={d.id}>
                    <td className="text-parchment">{d.username}</td>
                    <td className="num text-right text-gold-bright">{fmt(d.amount)}</td>
                    <td className="font-mono text-[0.7rem] text-muted">{d.reference}</td>
                    <td className="text-right text-[0.68rem] text-muted">{timeAgo(d.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
            <h2 className="display text-sm text-parchment">Withdrawals to pay</h2>
            <Link href="/admin/withdrawals" className="text-[0.65rem] uppercase tracking-[0.14em] text-gold-bright hover:underline">
              {metrics.pendingWithdrawals} pending · {fmt(metrics.pendingWithdrawalsAmount)} gold
            </Link>
          </div>
          {withdrawals.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted">Nothing to send.</p>
          ) : (
            <table className="table">
              <tbody>
                {withdrawals.slice(0, 4).map((w) => (
                  <tr key={w.id}>
                    <td className="text-parchment">{w.username}</td>
                    <td className="num text-right text-gold-bright">{fmt(w.amount)}</td>
                    <td className="text-[0.7rem] text-muted">{w.destination ?? "—"}</td>
                    <td className="text-right text-[0.68rem] text-muted">{timeAgo(w.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="card overflow-hidden">
          <div className="border-b border-line/70 px-4 py-3">
            <h2 className="display text-sm text-parchment">Latest ledger movements</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Tx</th>
                  <th>Kind</th>
                  <th>Player</th>
                  <th>Memo</th>
                  <th className="text-right">When</th>
                </tr>
              </thead>
              <tbody>
                {txs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-muted">
                      No movements yet.
                    </td>
                  </tr>
                )}
                {txs.map((t) => (
                  <tr key={String(t.id)}>
                    <td className="num text-muted">#{String(t.id)}</td>
                    <td className="text-parchment">{String(t.kind).replace(/_/g, " ")}</td>
                    <td className="text-muted">{t.username ? String(t.username) : "—"}</td>
                    <td className="text-[0.72rem] text-muted">{t.memo ? String(t.memo) : "—"}</td>
                    <td className="text-right text-[0.68rem] text-muted">{shortDate(String(t.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-line/70 px-4 py-3">
            <h2 className="display text-sm text-parchment">Table health</h2>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Game</th>
                <th className="text-right">RTP</th>
                <th className="text-right">Max bet</th>
                <th className="text-right">State</th>
              </tr>
            </thead>
            <tbody>
              {GAME_KEYS.map((game) => {
                const g = settings[game];
                return (
                  <tr key={game}>
                    <td>
                      <Link href="/admin/odds" className="text-parchment hover:text-gold-bright">
                        {GAME_META[game].name}
                      </Link>
                    </td>
                    <td className="num text-right text-gold-bright">{pct(rtpFor(game, g.config))}</td>
                    <td className="num text-right text-muted">{fmt(g.maxBet)}</td>
                    <td className="text-right">
                      <span className={`badge ${g.enabled ? "badge-teal" : "badge-rose"}`}>{g.enabled ? "open" : "closed"}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t border-line/70 px-4 py-3 text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">
            {metrics.ledger.balanced ? "Ledger balances at zero" : "Ledger does NOT balance"} · {fmt(metrics.ledger.entries)}{" "}
            entries · {num(metrics.activeBets) > 0 ? `${fmt(metrics.activeBets)} in open rounds` : "no open rounds"}
          </div>
        </div>
      </div>
    </div>
  );
}
