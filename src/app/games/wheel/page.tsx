import Link from "next/link";
import { csrfFor, getSessionUser, playBlock } from "@/lib/auth";
import { translator } from "@/lib/i18n";
import { getGameSettings, rtpFor } from "@/lib/config";
import { q1 } from "@/lib/db";
import { shortDate } from "@/lib/format";
import { WheelGame } from "@/components/WheelGame";
import { OddsCard, WheelTable } from "@/components/PublicOdds";
import { SignInPrompt } from "@/components/SignInPrompt";
import type { WheelConfig } from "@/lib/games/wheel";

export default async function WheelPage() {
  const user = await getSessionUser();
  const { t } = await translator();
  const settings = await getGameSettings("wheel");
  const config = settings.config as WheelConfig;
  const rtp = rtpFor("wheel", config);
  const seed = user ? await q1(`SELECT server_seed_hash FROM player_seeds WHERE user_id = $1`, [user.id]) : null;
  const blocked = user ? playBlock(user) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Table 02 · weighted wheel</p>
          <h1 className="display mt-2 text-3xl text-parchment">Fortune Wheel</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Segments are weighted and published. The pointer lands where the server seed says it lands.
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
            <WheelGame
              config={config}
              initialBalance={user.balance}
              initialBet={Math.min(settings.maxBet, Math.max(settings.minBet, 100))}
              csrf={csrfFor(user)}
              minBet={settings.minBet}
              maxBet={settings.maxBet}
              maxPayout={settings.maxPayout}
              labels={{
                spin: t("spin"),
                spinAgain: t("spin_again"),
                bet: t("bet"),
                win: t("win"),
                totalWin: t("total_win"),
              }}
            />
          ) : (
            <SignInPrompt
              title="The wheel opens at your seat"
              body="Register with your exact Parlamentum username, deposit in-game gold, then spin. Gold only — no cash value."
            />
          )}

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Provably fair</p>
              <span className="badge badge-teal">server RNG</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Outcomes come from HMAC-SHA256 of your committed server seed, your client seed and the bet nonce. Rotate
              your seed from the wallet to reveal the previous one and check past spins.
            </p>
            {seed && (
              <p className="mt-2 break-all font-mono text-[0.68rem] text-gold/80">{String(seed.server_seed_hash)}</p>
            )}
            <p className="mt-2 text-[0.65rem] uppercase tracking-[0.16em] text-muted/70">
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
          <WheelTable config={config} />
        </aside>
      </div>
    </div>
  );
}
