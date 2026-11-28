import { requireAdmin, csrfFor } from "@/lib/auth";
import { getWalletSettings } from "@/lib/config";
import { AdminSettingsForm } from "@/components/AdminSettingsForm";
import { q } from "@/lib/db";
import { shortDate } from "@/lib/format";

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();
  const wallet = await getWalletSettings();
  const recent = await q(
    `SELECT id, actor, action, target, created_at FROM audit_log ORDER BY id DESC LIMIT 15`,
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Safeguards</p>
        <h2 className="display mt-1 text-xl text-parchment">Limits &amp; thresholds</h2>
        <p className="mt-1 max-w-2xl text-xs text-muted">
          Per-game bet caps, payout caps and daily wager limits live in the odds editor. This page controls wallet
          thresholds, the payout name and deposit instructions.
        </p>
      </div>

      <AdminSettingsForm csrf={csrfFor(admin)} settings={wallet} />

      <div className="card overflow-hidden">
        <div className="border-b border-line/70 px-4 py-3">
          <h3 className="display text-sm text-parchment">Operator action log</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-muted">
                    No operator actions logged yet.
                  </td>
                </tr>
              )}
              {recent.map((row) => (
                <tr key={String(row.id)}>
                  <td className="text-[0.7rem] text-muted">{shortDate(String(row.created_at))}</td>
                  <td className="text-parchment">{String(row.actor)}</td>
                  <td className="text-muted">{String(row.action)}</td>
                  <td className="font-mono text-[0.68rem] text-muted">{row.target ? String(row.target) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
