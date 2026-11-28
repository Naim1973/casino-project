import { requireAdmin } from "@/lib/auth";
import { searchLedger } from "@/lib/admin";
import { ledgerIntegrity } from "@/lib/ledger";
import { fmt, shortDate } from "@/lib/format";

const KINDS = [
  "",
  "deposit",
  "withdrawal",
  "withdrawal_hold",
  "withdrawal_refund",
  "bet",
  "stake",
  "payout",
  "adjustment",
];

export default async function AdminLedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ username?: string; kind?: string; min?: string; max?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const username = (sp.username ?? "").trim();
  const kind = (sp.kind ?? "").trim();
  const min = sp.min ? Number(sp.min) : Number.NaN;
  const max = sp.max ? Number(sp.max) : Number.NaN;

  const rows = await searchLedger({ username, kind, min, max });
  const integrity = await ledgerIntegrity();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Double-entry book</p>
          <h2 className="display mt-1 text-xl text-parchment">Ledger search</h2>
          <p className="mt-1 text-xs text-muted">
            Append-only rows. Every transaction is balanced across accounts; sum of all entries must be zero.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[0.68rem]">
          <span className={`badge ${integrity.balanced ? "badge-teal" : "badge-rose"}`}>
            {integrity.balanced ? "balanced" : `imbalance ${fmt(integrity.sum)}`}
          </span>
          <span className="badge">{fmt(integrity.entries)} entries</span>
          <span className={`badge ${integrity.mismatch === 0 ? "badge-teal" : "badge-rose"}`}>
            {integrity.mismatch} cached mismatches
          </span>
        </div>
      </div>

      <form method="get" className="card flex flex-wrap items-end gap-2 p-3">
        <div>
          <label className="label" htmlFor="ledger-user">
            Username
          </label>
          <input id="ledger-user" name="username" defaultValue={username} className="input !w-40 !py-1.5 !text-xs" />
        </div>
        <div>
          <label className="label" htmlFor="ledger-kind">
            Kind
          </label>
          <select id="ledger-kind" name="kind" defaultValue={kind} className="input !w-40 !py-1.5 !text-xs">
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k ? k.replace(/_/g, " ") : "all"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ledger-min">
            Min |amount|
          </label>
          <input id="ledger-min" name="min" defaultValue={sp.min ?? ""} inputMode="numeric" className="input !w-28 !py-1.5 !text-xs" />
        </div>
        <div>
          <label className="label" htmlFor="ledger-max">
            Max |amount|
          </label>
          <input id="ledger-max" name="max" defaultValue={sp.max ?? ""} inputMode="numeric" className="input !w-28 !py-1.5 !text-xs" />
        </div>
        <button type="submit" className="btn btn-primary !py-1.5 !text-[0.65rem]">
          Filter
        </button>
      </form>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
          <h3 className="display text-sm text-parchment">{rows.length} entries</h3>
          <span className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">newest first · max 200</span>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Entry</th>
                <th>Tx</th>
                <th>Kind</th>
                <th>Account</th>
                <th>Player</th>
                <th>Memo</th>
                <th className="text-right">Delta</th>
                <th className="text-right">When</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-muted">
                    No entries match those filters.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.entryId}>
                  <td className="num text-muted">#{r.entryId}</td>
                  <td className="num text-muted">#{r.txId}</td>
                  <td className="text-parchment">{r.kind.replace(/_/g, " ")}</td>
                  <td className="font-mono text-[0.68rem] text-muted">{r.account}</td>
                  <td className="text-[0.78rem] text-muted">{r.username ?? "—"}</td>
                  <td className="text-[0.72rem] text-muted">{r.memo ?? "—"}</td>
                  <td className={`num text-right ${r.delta > 0 ? "text-teal" : "text-rose-bright"}`}>
                    {r.delta > 0 ? "+" : ""}
                    {fmt(r.delta)}
                  </td>
                  <td className="text-right text-[0.68rem] text-muted">{shortDate(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
