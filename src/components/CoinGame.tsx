"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cashRound, flipRound, startRound } from "@/app/actions/bets";
import type { CoinflipConfig } from "@/lib/games/coinflip";
import type { ActiveRound } from "@/lib/play";
import { fmt, pct } from "@/lib/format";
import { CrownMark } from "./GameIcon";

type Round = { id: number; stake: number; steps: number; potential: number };

export function CoinGame({
  config,
  initialBalance,
  initialBet,
  activeRound,
  csrf,
  minBet,
  maxBet,
  maxPayout,
  labels,
}: {
  config: CoinflipConfig;
  initialBalance: number;
  initialBet: number;
  activeRound: ActiveRound | null;
  csrf: string;
  minBet: number;
  maxBet: number;
  maxPayout: number;
  labels: { start: string; flip: string; cashout: string; bet: string; win: string; lost: string };
}) {
  const router = useRouter();
  const [stake, setStake] = useState(String(initialBet));
  const [balance, setBalance] = useState(initialBalance);
  const [round, setRound] = useState<Round | null>(
    activeRound ? { id: activeRound.id, stake: activeRound.stake, steps: activeRound.steps, potential: activeRound.potential } : null,
  );
  const [flipping, setFlipping] = useState(false);
  const [message, setMessage] = useState<string | null>(
    activeRound ? `Round resumed at ${activeRound.steps} win${activeRound.steps === 1 ? "" : "s"}.` : null,
  );
  const [tone, setTone] = useState<"win" | "lose" | "idle">("idle");
  const [error, setError] = useState<string | null>(null);
  const [coinFace, setCoinFace] = useState<"crown" | "empty">("crown");

  const stakeValue = Number(stake.replace(/[^\d]/g, "")) || 0;

  async function begin() {
    if (flipping) return;
    if (!Number.isInteger(stakeValue) || stakeValue < minBet || stakeValue > maxBet) {
      setError(`Stake must be between ${fmt(minBet)} and ${fmt(maxBet)} gold.`);
      return;
    }
    if (stakeValue > balance) {
      setError("Not enough gold for that stake.");
      return;
    }
    setError(null);
    const res = await startRound(stakeValue, csrf);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setRound({ id: res.roundId, stake: res.stake, steps: 0, potential: res.stake });
    setBalance(res.balance);
    setMessage("Round open. Flip for double or take the stake back.");
    setTone("idle");
    router.refresh();
  }

  async function flip() {
    if (!round || flipping) return;
    setFlipping(true);
    setError(null);
    setMessage(null);

    const res = await flipRound(round.id, csrf);
    await new Promise((r) => setTimeout(r, 900));

    if (!res.ok) {
      setError(res.error);
      setFlipping(false);
      return;
    }
    setCoinFace(res.win ? "crown" : "empty");
    setBalance(res.balance);
    setFlipping(false);

    if (!res.win) {
      setRound(null);
      setTone("lose");
      setMessage(`${labels.lost} ${fmt(round.stake)} gold.`);
    } else if (res.status === "cashed") {
      setRound(null);
      setTone("win");
      setMessage(`${labels.win} ${fmt(res.potential)} gold — maximum payout reached and banked.`);
    } else {
      setRound({ id: round.id, stake: round.stake, steps: res.steps, potential: res.potential });
      setTone("win");
      setMessage(`${labels.win} Potential now ${fmt(res.potential)} gold. Cash out or ride on.`);
    }
    router.refresh();
  }

  async function cash() {
    if (!round || flipping) return;
    setError(null);
    const res = await cashRound(round.id, csrf);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setBalance(res.balance);
    setRound(null);
    setTone("win");
    setMessage(`Cashed out ${fmt(res.payout)} gold after ${res.steps} win${res.steps === 1 ? "" : "s"}.`);
    router.refresh();
  }

  return (
    <div className="card card-gold overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
        <div>
          <p className="eyebrow">Let it ride</p>
          <h2 className="display mt-1 text-lg text-parchment">Double or Cash Out</h2>
        </div>
        <div className="text-right">
          <p className="eyebrow">Balance</p>
          <p className="num font-display text-lg text-gold-bright">{fmt(balance)}</p>
        </div>
      </div>

      <div className="px-5 py-7">
        <div className="mx-auto flex h-40 w-40 items-center justify-center">
          <div
            className={`relative flex h-36 w-36 items-center justify-center rounded-full border-2 border-gold-bright/80 bg-[radial-gradient(circle_at_32%_28%,#3a2c0e,#0c111d_70%)] shadow-[0_0_50px_-12px_rgba(212,160,42,0.7)] ${
              flipping ? "cc-coin-spin" : ""
            }`}
          >
            <div className="absolute inset-2 rounded-full border border-gold/30" />
            {coinFace === "crown" ? (
              <CrownMark className="h-16 w-16" />
            ) : (
              <span className="display text-2xl text-muted">—</span>
            )}
          </div>
        </div>

        <div className="mt-4 text-center">
          {round ? (
            <>
              <p className="eyebrow">Potential payout</p>
              <p className="num display mt-1 text-3xl text-gold-bright">{fmt(round.potential)}</p>
              <p className="mt-1 text-xs text-muted">
                Stake {fmt(round.stake)} · {round.steps} win{round.steps === 1 ? "" : "s"} · {pct(config.winChance)} per
                flip · cap {fmt(maxPayout)}
              </p>
            </>
          ) : (
            <>
              <p className="eyebrow">New round</p>
              <p className="display mt-1 text-2xl text-parchment">{fmt(stakeValue)} gold</p>
              <p className="mt-1 text-xs text-muted">
                {config.winChance}% chance to double · up to {config.maxSteps} flips
              </p>
            </>
          )}
        </div>

        <div className="mt-3 min-h-[2.6rem] text-center" aria-live="polite">
          {error ? (
            <p className="text-sm text-rose-bright">{error}</p>
          ) : message ? (
            <p
              className={`text-sm ${
                tone === "lose" ? "text-rose-bright" : tone === "win" ? "text-gold-bright" : "text-muted"
              }`}
            >
              {message}
            </p>
          ) : (
            <p className="text-xs text-muted">One losing flip forfeits the stake.</p>
          )}
        </div>
      </div>

      <div className="border-t border-line/70 bg-[#080c15] px-4 py-4">
        {round ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={flip}
              disabled={flipping}
              className="btn btn-primary flex-1 !py-3.5"
            >
              {flipping ? "…" : labels.flip}
            </button>
            <button
              type="button"
              onClick={cash}
              disabled={flipping || round.steps < 1}
              className="btn btn-teal flex-1 !py-3.5"
            >
              {labels.cashout} {fmt(round.potential)}
            </button>
          </div>
        ) : (
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="label" htmlFor="coin-stake">
                {labels.bet}
              </label>
              <input
                id="coin-stake"
                inputMode="numeric"
                className="input num"
                value={stake}
                onChange={(e) => setStake(e.target.value.replace(/[^\d]/g, ""))}
                disabled={flipping}
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1.5">
              {[10, 50, 100, 500, 1000].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={v > maxBet}
                  onClick={() => setStake(String(v))}
                  className="badge hover:border-gold/60 hover:text-gold-bright disabled:opacity-40"
                >
                  {fmt(v)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={begin}
              className="btn btn-primary !py-3 sm:min-w-[140px]"
              disabled={flipping || balance < minBet}
            >
              {labels.start}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
