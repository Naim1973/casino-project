import Link from "next/link";
import { getAllGameSettings, GAME_KEYS, GAME_META, rtpFor } from "@/lib/config";
import { fmt, pct, shortDate } from "@/lib/format";
import { translator } from "@/lib/i18n";

export default async function GamesPage() {
  const settings = await getAllGameSettings();
  const { t } = await translator();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <p className="eyebrow">The floor</p>
      <h1 className="display mt-2 text-3xl text-parchment">{t("nav_games")}</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">
        Four tables, one ledger. Every RTP below is the exact theoretical return of the published paytable — not a
        marketing number.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GAME_KEYS.map((game, index) => {
          const game_settings = settings[game];
          const rtp = rtpFor(game, game_settings.config);
          return (
            <Link
              key={game}
              href={GAME_META[game].href}
              className="card group flex flex-col p-5 transition-all hover:border-gold/45 hover:shadow-[0_0_40px_-20px_rgba(212,160,42,0.6)]"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="eyebrow">Table 0{index + 1}</p>
                  <h2 className="display mt-1.5 text-xl text-parchment group-hover:text-gold-bright">
                    {GAME_META[game].name}
                  </h2>
                </div>
                <span className={`badge ${game_settings.enabled ? "badge-teal" : "badge-rose"}`}>
                  {game_settings.enabled ? "open" : "closed"}
                </span>
              </div>
              <p className="mt-2 text-sm text-muted">{GAME_META[game].blurb}</p>
              <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-md border border-line/70 bg-[#080c15] px-2.5 py-2">
                  <p className="text-[0.58rem] uppercase tracking-[0.16em] text-muted/70">RTP</p>
                  <p className="num mt-0.5 font-display text-sm text-gold-bright">{pct(rtp)}</p>
                </div>
                <div className="rounded-md border border-line/70 bg-[#080c15] px-2.5 py-2">
                  <p className="text-[0.58rem] uppercase tracking-[0.16em] text-muted/70">Max bet</p>
                  <p className="num mt-0.5 font-display text-sm text-parchment">{fmt(game_settings.maxBet)}</p>
                </div>
              </div>
              <p className="mt-auto pt-4 text-[0.65rem] uppercase tracking-[0.16em] text-muted/60">
                Odds updated {shortDate(game_settings.updatedAt)}
              </p>
            </Link>
          );
        })}
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="border-b border-line/70 px-5 py-3">
          <p className="eyebrow">Compare tables</p>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Game</th>
                <th className="text-right">RTP</th>
                <th className="text-right">House edge</th>
                <th className="text-right">Min bet</th>
                <th className="text-right">Max bet</th>
                <th className="text-right">Max payout</th>
                <th className="text-right">Daily cap</th>
              </tr>
            </thead>
            <tbody>
              {GAME_KEYS.map((game) => {
                const g = settings[game];
                const rtp = rtpFor(game, g.config);
                return (
                  <tr key={game}>
                    <td className="text-parchment">{GAME_META[game].name}</td>
                    <td className="num text-right text-gold-bright">{pct(rtp)}</td>
                    <td className="num text-right text-rose-bright">{pct(Math.max(0, 100 - rtp))}</td>
                    <td className="num text-right text-muted">{fmt(g.minBet)}</td>
                    <td className="num text-right text-muted">{fmt(g.maxBet)}</td>
                    <td className="num text-right text-muted">{fmt(g.maxPayout)}</td>
                    <td className="num text-right text-muted">{fmt(g.dailyWagerLimit)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
