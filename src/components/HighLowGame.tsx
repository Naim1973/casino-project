"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { dealHighLowCard, resolveHighLowCard } from "@/app/actions/bets";
import { rankLabel, suitGlyph, type HighlowConfig } from "@/lib/games/highlow";
import type { OpenHighlow } from "@/lib/play";
import { fmt } from "@/lib/format";
import { CrownMark } from "./GameIcon";

type Round = { id: number; bet: number; card: number; suit: number; multiplier: number };
type Result = {
  card: number;
  suit: number;
  nextCard: number;
  nextSuit: number;
  win: boolean;
  tie: boolean;
  payout: number;
  choice: "higher" | "lower";
};

function PlayingCard({
  rank,
  suit,
  faceDown = false,
  tone = "idle",
}: {
  rank?: number;
  suit?: number;
  faceDown?: boolean;
  tone?: "idle" | "win" | "lose";
}) {
  const red = suit === 1 || suit === 2;
  const border =
    tone === "win"
      ? "border-teal/70 shadow-[0_0_30px_-6px_rgba(47,181,165,0.7)]"
      : tone === "lose"
        ? "border-rose/60"
        : "border-gold/40";
  return (
    <div
      className={`relative flex h-36 w-[6.5rem] select-none flex-col items-center justify-center rounded-xl border bg-[radial-gradient(circle_at_30%_20%,#172033,#080c15_75%)] sm:h-44 sm:w-32 ${border}`}
    >
      {faceDown || !rank ? (
        <>
          <div className="absolute inset-2 rounded-lg border border-gold/15" />
          <CrownMark className="h-10 w-10 opacity-60" />
          <span className="mt-2 text-[0.55rem] uppercase tracking-[0.28em] text-gold/50">Crown</span>
        </>
      ) : (
        <>
          <span className={`font-display text-4xl leading-none ${red ? "text-[#e0797f]" : "text-parchment"}`}>
            {rankLabel(rank)}
          </span>
          <span className={`mt-1 text-2xl ${red ? "text-[#e0797f]" : "text-parchment/90"}`}>{suitGlyph(suit ?? 0)}</span>
        </>
      )}
    </div>
  );
}

export function HighLowGame({
  config,
  initialBalance,
  initialBet,
  openRound,
  csrf,
  minBet,
  maxBet,
  maxPayout,
}: {
  config: HighlowConfig;
  initialBalance: number;
  initialBet: number;
  openRound: OpenHighlow | null;
  csrf: string;
  minBet: number;
  maxBet: number;
  maxPayout: number;
}) {
  const router = useRouter();
  const [round, setRound] = useState<Round | null>(openRound ?? null);
  const [bet, setBet] = useState(String(openRound?.bet ?? initialBet));
  const [balance, setBalance] = useState(initialBalance);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const betValue = Number(bet.replace(/[^\d]/g, "")) || 0;
  const potential = round ? Math.min(maxPayout, Math.round(round.bet * round.multiplier)) : 0;

  async function deal() {
    if (busy) return;
    if (!Number.isInteger(betValue) || betValue < minBet || betValue > maxBet) {
      setError(`Bet must be between ${fmt(minBet)} and ${fmt(maxBet)} gold.`);
      return;
    }
    if (betValue > balance) {
      setError("Not enough gold for that bet.");
      return;
    }
    setBusy(true);
    setError(null);
    setResult(null);
    const res = await dealHighLowCard(betValue, csrf);
    if (!res.ok) {
      setError(res.error);
      setBusy(false);
      return;
    }
    setRound({ id: res.roundId, bet: res.bet, card: res.card, suit: res.suit, multiplier: res.multiplier });
    setBalance(res.balance);
    setBusy(false);
    router.refresh();
  }

  async function choose(choice: "higher" | "lower") {
    if (!round || busy) return;
    setBusy(true);
    setError(null);
    const res = await resolveHighLowCard(round.id, choice, csrf);
    await new Promise((r) => setTimeout(r, 650));
    if (!res.ok) {
      setError(res.error);
      setBusy(false);
      return;
    }
    setResult({
      card: res.card,
      suit: res.suit,
      nextCard: res.nextCard,
      nextSuit: res.nextSuit,
      win: res.win,
      tie: res.tie,
      payout: res.payout,
      choice,
    });
    setBalance(res.balance);
    setRound(null);
    setBusy(false);
    router.refresh();
  }

  const tone = result ? (result.win ? "win" : "lose") : "idle";

  return (
    <div className="card card-gold overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
        <div>
          <p className="eyebrow">One card · one call</p>
          <h2 className="display mt-1 text-lg text-parchment">High-Low</h2>
        </div>
        <div className="text-right">
          <p className="eyebrow">Balance</p>
          <p className="num font-display text-lg text-gold-bright">{fmt(balance)}</p>
        </div>
      </div>

      <div className="px-4 py-7">
        <div className="flex items-end justify-center gap-4 sm:gap-7">
          <div className="text-center">
            <p className="mb-2 text-[0.6rem] uppercase tracking-[0.2em] text-muted/70">
              {result ? "First card" : round ? "Your card" : "Deal"}
            </p>
            <PlayingCard rank={result ? result.card : round?.card} suit={result ? result.suit : round?.suit} faceDown={!round && !result} />
          </div>
          <div className="pb-16 text-gold/40">→</div>
          <div className="text-center">
            <p className="mb-2 text-[0.6rem] uppercase tracking-[0.2em] text-muted/70">Next</p>
            <PlayingCard
              rank={result?.nextCard}
              suit={result?.nextSuit}
              faceDown={!result}
              tone={result ? tone : "idle"}
            />
          </div>
        </div>

        <div className="mt-5 min-h-[2.8rem] text-center" aria-live="polite">
          {error ? (
            <p className="text-sm text-rose-bright">{error}</p>
          ) : result ? (
            <p className={`display text-sm ${result.win ? "text-gold-bright" : "text-rose-bright"}`}>
              {result.tie
                ? "Tie — the house takes ties."
                : result.win
                  ? `Correct · paid ${fmt(result.payout)} gold`
                  : "Wrong call · stake lost"}{" "}
              <span className="text-muted">
                ({rankLabel(result.card)} → {rankLabel(result.nextCard)})
              </span>
            </p>
          ) : round ? (
            <>
              <p className="eyebrow">Potential return</p>
              <p className="num display mt-1 text-2xl text-gold-bright">{fmt(potential)}</p>
              <p className="mt-1 text-[0.68rem] text-muted">
                Bet {fmt(round.bet)} · {round.multiplier}× on a win · ties lose
              </p>
            </>
          ) : (
            <p className="text-xs text-muted">
              A winning call pays {config.payoutMultiplier}× · max payout {fmt(maxPayout)} gold
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-line/70 bg-[#080c15] px-4 py-4">
        {round ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => choose("higher")}
              disabled={busy}
              className="btn btn-primary flex-1 !py-3.5"
            >
              Higher ↑
            </button>
            <button
              type="button"
              onClick={() => choose("lower")}
              disabled={busy}
              className="btn btn-teal flex-1 !py-3.5"
            >
              Lower ↓
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[130px] flex-1">
              <label className="label" htmlFor="hl-bet">
                Bet
              </label>
              <input
                id="hl-bet"
                inputMode="numeric"
                className="input num"
                value={bet}
                onChange={(e) => setBet(e.target.value.replace(/[^\d]/g, ""))}
                disabled={busy}
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1.5">
              {[10, 50, 100, 500, 1000].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={busy || v > maxBet}
                  onClick={() => setBet(String(v))}
                  className="badge hover:border-gold/60 hover:text-gold-bright disabled:opacity-40"
                >
                  {fmt(v)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={deal}
              disabled={busy || balance < minBet}
              className="btn btn-primary w-full !py-3.5 sm:w-auto sm:min-w-[170px]"
            >
              {busy ? "…" : result ? "Deal again" : "Deal a card"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
