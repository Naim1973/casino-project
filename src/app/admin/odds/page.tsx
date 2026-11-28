import { requireAdmin, csrfFor } from "@/lib/auth";
import { getAllGameSettings, GAME_KEYS, GAME_META, rtpFor } from "@/lib/config";
import { recentOddsAudit } from "@/lib/admin";
import { OddsForm } from "@/components/OddsForm";
import { shortDate } from "@/lib/format";

export default async function AdminOddsPage() {
  const admin = await requireAdmin();
  const settings = await getAllGameSettings();
  const audit = await recentOddsAudit(40);
  const csrf = csrfFor(admin);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Odds control</p>
          <h2 className="display mt-1 text-xl text-parchment">RTP, weights and limits</h2>
          <p className="mt-1 max-w-2xl text-xs text-muted">
            Theoretical RTP is computed from the exact published paytable. Auto-tune scales the configuration so the
            table lands on your target; without it, the current RTP is shown after saving. Every change is recorded in
            the audit trail below and publicly reflected on the game pages.
          </p>
        </div>
        <div className="flex gap-2">
          {GAME_KEYS.map((g) => (
            <a key={g} href={`#${g}`} className="badge hover:border-gold/50 hover:text-gold-bright">
              {GAME_META[g].name}
            </a>
          ))}
        </div>
      </div>

      {GAME_KEYS.map((game) => (
        <div key={game} id={game}>
          <OddsForm
            settings={settings[game]}
            csrf={csrf}
            currentRtp={rtpFor(game, settings[game].config)}
            title={GAME_META[game].name}
          />
        </div>
      ))}

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
          <h3 className="display text-sm text-parchment">Odds audit trail</h3>
          <span className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">immutable · newest first</span>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Table</th>
                <th>Operator</th>
                <th>Change</th>
                <th>Snapshot</th>
              </tr>
            </thead>
            <tbody>
              {audit.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-muted">
                    No odds changes logged yet.
                  </td>
                </tr>
              )}
              {audit.map((row) => (
                <tr key={row.id}>
                  <td className="text-[0.7rem] text-muted">{shortDate(row.createdAt)}</td>
                  <td className="text-parchment">{row.game}</td>
                  <td className="text-muted">{row.actor}</td>
                  <td className="text-[0.75rem] text-muted">{row.summary}</td>
                  <td>
                    <details className="text-[0.68rem] text-muted">
                      <summary className="cursor-pointer text-gold/80">view</summary>
                      <pre className="mt-1 max-h-52 w-72 overflow-auto rounded border border-line/80 bg-[#050810] p-2 font-mono text-[0.6rem]">
                        {JSON.stringify(row.after, null, 1)}
                      </pre>
                    </details>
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
