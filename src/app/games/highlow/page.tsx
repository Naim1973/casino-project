import Link from "next/link";
import { csrfFor, getSessionUser, playBlock } from "@/lib/auth";
import { getGameSettings, rtpFor } from "@/lib/config";
import { getOpenHighlow } from "@/lib/play";
import { q1 } from "@/lib/db";
import { shortDate } from "@/lib/format";
import { HighLowGame } from "@/components/HighLowGame";
import { HighlowTable, OddsCard } from "@/components/PublicOdds";
import { SignInPrompt } from "@/components/SignInPrompt";
import type { HighlowConfig } from "@/lib/games/highlow";

export default async function HighlowPage() {
  const user = await getSessionUser();
  const settings = await getGameSettings("highlow");
  const config = settings.config as HighlowConfig;
  const rtp = rtpFor("highlow", config);
  const open = user ? await getOpenHighlow(user.id) : null;
  const blocked = user ? playBlock(user) : null;
  const seed = user ? await q1(`SELECT server_seed_hash FROM player_seeds WHERE user_id = $1`, [user.id]) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Table 04 · single card</p>
          <h1 className="display mt-2 text-3xl text-parchment">High-Low</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            One card on the table. Call the next one higher or lower. Ties lose — the multiplier already pays for that.
          </p>
        </div>
        <Link href="/games" className="btn btn-ghost !py-2 !text-[0.7rem]">
          ← All games
        </Link>
      </div>

      {blocked && (
        <div className="mt-5 rounded-lg border border-rose/50 bg-rose/10 px-4 py-3 text-sm text-[#e9a1a6]">{blocked}</div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {user && !blocked ? (
            <HighLowGame
              config={config}
              initialBalance={user.balance}
              initialBet={Math.min(settings.maxBet, Math.max(settings.minBet, 100))}
              openRound={open}
              csrf={csrfFor(user)}
              minBet={settings.minBet}
              maxBet={settings.maxBet}
              maxPayout={settings.maxPayout}
            />
          ) : (
            <SignInPrompt
              title="Take a seat at the card table"
              body="Register with your exact Parlamentum username and deposit in-game gold. Every stake, win and loss is written to the immutable ledger."
            />
          )}

          <div className="card p-5">
            <p className="eyebrow">How the round settles</p>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
              <li>• The stake is taken when the card is dealt; the payout multiplier is locked for that round.</li>
              <li>• Call higher or lower against the shown card. Equal ranks lose.</li>
              <li>• A win pays the published multiplier, capped by the table maximum.</li>
              <li>• An open card survives a reload — settle it before dealing another.</li>
            </ul>
            <p className="mt-3 text-[0.65rem] uppercase tracking-[0.16em] text-muted/70">
              Odds last changed {shortDate(settings.updatedAt)}
            </p>
            {seed && (
              <p className="mt-2 break-all font-mono text-[0.65rem] text-gold/70">{String(seed.server_seed_hash)}</p>
            )}
          </div>
        </div>

        <aside className="space-y-4">
          <OddsCard
            rtp={rtp}
            minBet={settings.minBet}
            maxBet={settings.maxBet}
            maxPayout={settings.maxPayout}
            dailyLimit={settings.dailyWagerLimit}
            updatedAt={settings.updatedAt}
            updatedBy={settings.updatedBy}
          />
          <HighlowTable config={config} />
        </aside>
      </div>
    </div>
  );
}
