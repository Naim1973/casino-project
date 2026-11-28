import Link from "next/link";
import { csrfFor, getSessionUser, playBlock } from "@/lib/auth";
import { translator } from "@/lib/i18n";
import { getGameSettings, rtpFor } from "@/lib/config";
import { getActiveRound } from "@/lib/play";
import { shortDate } from "@/lib/format";
import { CoinGame } from "@/components/CoinGame";
import { CoinflipTable, OddsCard } from "@/components/PublicOdds";
import { SignInPrompt } from "@/components/SignInPrompt";
import type { CoinflipConfig } from "@/lib/games/coinflip";

export default async function CoinflipPage() {
  const user = await getSessionUser();
  const { t } = await translator();
  const settings = await getGameSettings("coinflip");
  const config = settings.config as CoinflipConfig;
  const rtp = rtpFor("coinflip", config);
  const active = user ? await getActiveRound(user.id) : null;
  const blocked = user ? playBlock(user) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Table 03 · let it ride</p>
          <h1 className="display mt-2 text-3xl text-parchment">Double or Cash Out</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Each flip doubles the pot. Stop whenever you like — the next flip is the one that can take it all.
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
            <CoinGame
              config={config}
              initialBalance={user.balance}
              initialBet={Math.min(settings.maxBet, Math.max(settings.minBet, 100))}
              activeRound={active}
              csrf={csrfFor(user)}
              minBet={settings.minBet}
              maxBet={settings.maxBet}
              maxPayout={settings.maxPayout}
              labels={{
                start: "Open round",
                flip: "Flip coin",
                cashout: "Cash out",
                bet: "Stake",
                win: "Win —",
                lost: "Lost the stake —",
              }}
            />
          ) : (
            <SignInPrompt
              title="Take a seat at the coin"
              body="Register with your exact Parlamentum username and deposit in-game gold. Stakes and payouts are recorded in an immutable ledger."
            />
          )}

          <div className="card p-5">
            <p className="eyebrow">How the round settles</p>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
              <li>• The stake leaves your balance the moment the round opens.</li>
              <li>• A winning flip multiplies the potential payout; nothing is credited until you cash out.</li>
              <li>• A losing flip ends the round and forfeits the stake.</li>
              <li>• The round auto-banks when it hits the published max payout or the flip cap.</li>
              <li>• An unfinished round stays open across visits — resume it here.</li>
            </ul>
            <p className="mt-3 text-[0.65rem] uppercase tracking-[0.16em] text-muted/70">
              Odds last changed {shortDate(settings.updatedAt)}
            </p>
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
          <CoinflipTable config={config} />
        </aside>
      </div>
    </div>
  );
}
