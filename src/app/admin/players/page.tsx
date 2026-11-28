import { requireAdmin, csrfFor } from "@/lib/auth";
import { listPlayers } from "@/lib/admin";
import { fmt, shortDate, timeAgo } from "@/lib/format";
import { PlayerStatusForm } from "@/components/AdminActions";

export default async function AdminPlayersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const admin = await requireAdmin();
  const { q: rawQuery } = await searchParams;
  const query = (rawQuery ?? "").trim();
  const players = await listPlayers(query);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Register</p>
          <h2 className="display mt-1 text-xl text-parchment">Players &amp; balances</h2>
          <p className="mt-1 text-xs text-muted">
            Freeze blocks betting but allows withdrawals. Ban blocks the account at sign-in. Actions are audit-logged.
          </p>
        </div>
        <form method="get" className="flex items-center gap-2">
          <input name="q" defaultValue={query} placeholder="Search username" className="input !w-44 !py-2 !text-xs" />
          <button type="submit" className="btn btn-ghost !py-2 !text-[0.65rem]">
            Search
          </button>
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
          <h3 className="display text-sm text-parchment">{players.length} accounts</h3>
          <span className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">newest first · max 200</span>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Player</th>
                <th>Status</th>
                <th className="text-right">Balance</th>
                <th className="text-right">Wagered</th>
                <th className="text-right">Deposited</th>
                <th className="text-right">Joined</th>
                <th className="text-right">Last seen</th>
                <th>Controls</th>
              </tr>
            </thead>
            <tbody>
              {players.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-muted">
                    No accounts match.
                  </td>
                </tr>
              )}
              {players.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className="text-parchment">{p.username}</span>
                    {p.role === "admin" && <span className="badge badge-gold ml-2">operator</span>}
                    {p.selfExcludedUntil && new Date(p.selfExcludedUntil) > new Date() && (
                      <span className="badge badge-rose ml-2">excluded</span>
                    )}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        p.status === "active" ? "badge-teal" : p.status === "frozen" ? "badge-gold" : "badge-rose"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="num text-right text-gold-bright">{fmt(p.balance)}</td>
                  <td className="num text-right text-muted">{fmt(p.wagered)}</td>
                  <td className="num text-right text-muted">{fmt(p.deposited)}</td>
                  <td className="text-right text-[0.7rem] text-muted">{shortDate(p.createdAt)}</td>
                  <td className="text-right text-[0.7rem] text-muted">{p.lastLogin ? timeAgo(p.lastLogin) : "never"}</td>
                  <td>
                    {p.role === "admin" ? (
                      <span className="text-[0.65rem] text-muted/70">—</span>
                    ) : (
                      <PlayerStatusForm playerId={p.id} status={p.status} csrf={csrfFor(admin)} />
                    )}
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
