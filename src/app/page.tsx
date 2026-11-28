import Link from "next/link";
import { getSessionUser, csrfFor, playBlock } from "@/lib/auth";
import { translator } from "@/lib/i18n";
import { getGameSettings, rtpFor } from "@/lib/config";
import { q1 } from "@/lib/db";
import { fmt, shortDate } from "@/lib/format";
import { SlotMachine } from "@/components/SlotMachine";
import { OddsCard, SlotPaytable } from "@/components/PublicOdds";
import { CrownMark, GameIcon } from "@/components/GameIcon";
import type { SlotConfig } from "@/lib/games/slot";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const user = await getSessionUser();
  const { t } = await translator();
  const settings = await getGameSettings("slot");
  const config = settings.config as SlotConfig;
  const rtp = rtpFor("slot", config);
  const seed = user ? await q1(`SELECT server_seed_hash, nonce FROM player_seeds WHERE user_id = $1`, [user.id]) : null;
  const blocked = user ? playBlock(user) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{t("home_kicker")}</p>
          <h1 className="display mt-2 text-3xl text-parchment sm:text-4xl">{t("home_title")}</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">{t("home_lede")}</p>
        </div>
        <div className="hidden sm:block">
          <div className="thin-bar w-24" />
        </div>
      </div>

      {welcome && user && (
        <div className="mt-5 rounded-lg border border-teal/40 bg-teal/8 px-4 py-3 text-sm text-[#8fe0d5]">
          Seat taken, {user.username}. Deposit gold from your wallet to start spinning.
        </div>
      )}

      {blocked && (
        <div className="mt-5 rounded-lg border border-rose/50 bg-rose/10 px-4 py-3 text-sm text-[#e9a1a6]">{blocked}</div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {user && !blocked ? (
            <SlotMachine
              config={config}
              initialBalance={user.balance}
              initialBet={Math.min(settings.maxBet, Math.max(settings.minBet, 100))}
              csrf={csrfFor(user)}
              maxBet={settings.maxBet}
              minBet={settings.minBet}
              maxPayout={settings.maxPayout}
              labels={{
                spin: t("spin"),
                spinAgain: t("spin_again"),
                win: t("win"),
                noWin: t("no_win"),
                totalWin: t("total_win"),
                bet: t("bet"),
              }}
            />
          ) : (
            <div className="card card-gold relative overflow-hidden p-7">
              <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold/6 blur-2xl" />
              <CrownMark className="h-10 w-10" />
              <p className="eyebrow mt-5">Seat required</p>
              <h2 className="display mt-2 text-2xl text-parchment">
                {user ? "The table is closed for you right now" : "Register with your Parlamentum name"}
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
                {user
                  ? "Your account is frozen, banned or under a cool-down. Talk to the operator before the reels open again."
                  : "Your username is your seat. Deposit in-game gold, then spin for gold — nothing else."}
              </p>
              {!user && (
                <div className="mt-5 flex flex-wrap gap-2">
                  <Link href="/register" className="btn btn-primary">
                    {t("nav_register")}
                  </Link>
                  <Link href="/login" className="btn btn-ghost">
                    {t("nav_login")}
                  </Link>
                </div>
              )}
              <div className="mt-6 grid grid-cols-5 gap-2 opacity-60">
                {config.symbols.slice(0, 5).map((s) => (
                  <div key={s.id} className="flex aspect-square items-center justify-center rounded-lg border border-line bg-[#0b1020]">
                    <GameIcon id={s.id} className="h-7 w-7" />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/games/wheel" className="card group p-4 transition-colors hover:border-gold/40">
              <p className="eyebrow">{t("feature_wheel")}</p>
              <p className="mt-1 text-sm text-parchment group-hover:text-gold-bright">Weighted fortune wheel →</p>
            </Link>
            <Link href="/games/coinflip" className="card group p-4 transition-colors hover:border-gold/40">
              <p className="eyebrow">{t("feature_coin")}</p>
              <p className="mt-1 text-sm text-parchment group-hover:text-gold-bright">Double or cash out →</p>
            </Link>
            <Link href="/games/highlow" className="card group p-4 transition-colors hover:border-gold/40">
              <p className="eyebrow">High-Low</p>
              <p className="mt-1 text-sm text-parchment group-hover:text-gold-bright">One card, one call →</p>
            </Link>
            <Link href="/wallet" className="card group p-4 transition-colors hover:border-gold/40">
              <p className="eyebrow">{t("nav_wallet")}</p>
              <p className="mt-1 text-sm text-parchment group-hover:text-gold-bright">
                {user ? `${fmt(user.balance)} gold on hand →` : "Deposit & withdraw →"}
              </p>
            </Link>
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

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="eyebrow">{t("provably_fair")}</p>
              <span className="badge badge-teal">server RNG</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Every spin is drawn from a secret seed committed to you as a SHA-256 hash before play. Rotate the seed in
              your wallet to reveal the old one and verify past spins.
            </p>
            {seed ? (
              <div className="mt-3 space-y-2 rounded-lg border border-line/80 bg-[#080c15] p-3">
                <div>
                  <p className="text-[0.6rem] uppercase tracking-[0.16em] text-muted/70">Your commitment</p>
                  <p className="mt-1 break-all font-mono text-[0.68rem] text-gold/80">{String(seed.server_seed_hash)}</p>
                </div>
                <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">
                  Nonce {fmt(Number(seed.nonce))} · rotate from wallet
                </p>
              </div>
            ) : (
              <Link href="/help#fairness" className="mt-3 inline-block text-xs text-gold-bright hover:underline">
                How verification works →
              </Link>
            )}
          </div>

          <SlotPaytable config={config} />

          <div className="card p-5">
            <p className="eyebrow">Last odds change</p>
            <p className="mt-2 text-sm text-parchment">{shortDate(settings.updatedAt)}</p>
            <p className="mt-1 text-[0.7rem] text-muted">
              {settings.updatedBy ? `by ${settings.updatedBy}` : "initial configuration"} · every change is logged
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
