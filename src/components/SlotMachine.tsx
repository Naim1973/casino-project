"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { spinSlot } from "@/app/actions/bets";
import type { SlotConfig, SlotWin } from "@/lib/games/slot";
import { fmt } from "@/lib/format";
import { GameIcon } from "./GameIcon";

type SlotResponse =
  | {
      ok: true;
      payout: number;
      balance: number;
      grid: string[][];
      wins: SlotWin[];
      lineBet: number;
      capped: boolean;
      nonce: number;
    }
  | { ok: false; error: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function SlotMachine({
  config,
  initialBalance,
  initialBet,
  csrf,
  labels,
  maxBet,
  minBet,
  maxPayout,
}: {
  config: SlotConfig;
  initialBalance: number;
  initialBet: number;
  csrf: string;
  labels: { spin: string; spinAgain: string; win: string; noWin: string; totalWin: string; bet: string };
  maxBet: number;
  minBet: number;
  maxPayout: number;
}) {
  const router = useRouter();
  const symbolIds = useMemo(() => config.symbols.map((s) => s.id), [config.symbols]);
  const initialGrid = useMemo(
    () =>
      Array.from({ length: config.reels }, (_, reel) =>
        Array.from({ length: config.rows }, (_, row) => symbolIds[(reel * config.rows + row) % symbolIds.length]),
      ),
    [config.reels, config.rows, symbolIds],
  );

  const [display, setDisplay] = useState<string[][]>(initialGrid);
  const [bet, setBet] = useState(String(initialBet));
  const [lastBet, setLastBet] = useState(initialBet);
  const [balance, setBalance] = useState(initialBalance);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<Extract<SlotResponse, { ok: true }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const betValue = Number(bet.replace(/[^\d]/g, "")) || 0;
  const lineBet = Math.max(1, Math.floor(betValue / config.paylines.length));
  const bump = (delta: number) => {
    const next = Math.min(maxBet * 2, Math.max(0, betValue + delta));
    setBet(String(next));
  };

  const winningCells = new Set<string>();
  if (result) {
    for (const win of result.wins) {
      const line = config.paylines[win.line] ?? [];
      for (let i = 0; i < win.count; i++) winningCells.add(`${i}:${line[i]}`);
    }
  }

  async function spin(amount?: number) {
    if (spinning) return;
    const stake = amount ?? betValue;
    if (!Number.isInteger(stake) || stake < minBet || stake > maxBet) {
      setError(`Bet must be between ${fmt(minBet)} and ${fmt(maxBet)} gold.`);
      return;
    }
    if (stake > balance) {
      setError("Not enough gold for that bet.");
      return;
    }

    setBet(String(stake));
    setSpinning(true);
    setError(null);
    setResult(null);
    const startedAt = Date.now();
    setLastBet(stake);

    timer.current = setInterval(() => {
      setDisplay(
        Array.from({ length: config.reels }, (_, reel) =>
          Array.from({ length: config.rows }, () => symbolIds[Math.floor(Math.random() * symbolIds.length)]),
        ),
      );
    }, 65);

    let res: SlotResponse;
    try {
      res = (await spinSlot(stake, csrf)) as SlotResponse;
    } catch {
      res = { ok: false, error: "The table did not respond. Try again." };
    }

    const elapsed = Date.now() - startedAt;
    if (elapsed < 850) await sleep(850 - elapsed);
    if (timer.current) clearInterval(timer.current);
    timer.current = null;

    if (!res.ok) {
      setDisplay(initialGrid);
      setError(res.error);
      setSpinning(false);
      return;
    }

    for (let reel = 0; reel < config.reels; reel++) {
      setDisplay((prev) => prev.map((col, i) => (i === reel ? res.grid[reel] : col)));
      await sleep(120);
    }
    setDisplay(res.grid);
    setResult(res);
    setBalance(res.balance);
    setSpinning(false);
    router.refresh();
  }

  const label = result ? `${result.wins.length ? labels.win : labels.noWin}` : "";

  return (
    <div className="card card-gold overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
        <div>
          <p className="eyebrow">Five reels · five paylines</p>
          <h2 className="display mt-1 text-lg text-parchment">The Gilded Reels</h2>
        </div>
        <div className="text-right">
          <p className="eyebrow">Balance</p>
          <p className="num font-display text-lg text-gold-bright">{fmt(balance)}</p>
        </div>
      </div>

      <div className="relative px-3 py-4 sm:px-5">
        <div className="rounded-xl border border-gold/20 bg-[#050810] p-2 shadow-[inset_0_0_60px_rgba(212,160,42,0.06)]">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {display.map((column, reel) => (
              <div key={reel} className="grid grid-rows-3 gap-1.5 sm:gap-2">
                {column.map((symbolId, row) => {
                  const lit = winningCells.has(`${reel}:${row}`);
                  return (
                    <div
                      key={row}
                      className={`relative flex aspect-square items-center justify-center rounded-lg border transition-all duration-200 ${
                        lit
                          ? "border-gold-bright bg-gold/12 shadow-[0_0_22px_-4px_rgba(235,198,92,0.65)]"
                          : "border-line/80 bg-[#0b1020]"
                      }`}
                    >
                      <GameIcon id={symbolId} className={`h-7 w-7 sm:h-9 sm:w-9 ${spinning ? "opacity-80" : ""}`} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div aria-live="polite" className="mt-3 min-h-[2.2rem] text-center">
          {error ? (
            <p className="text-sm text-rose-bright">{error}</p>
          ) : result ? (
            <p className={`display text-sm ${result.payout > 0 ? "text-gold-bright" : "text-muted"}`}>
              {label}
              {result.payout > 0 ? ` · ${labels.totalWin} ${fmt(result.payout)}` : ""}
              {result.capped ? " · capped by table limit" : ""}
            </p>
          ) : (
            <p className="text-xs text-muted">
              Line bet {fmt(lineBet)} · max payout {fmt(maxPayout)}
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-line/70 bg-[#080c15] px-4 py-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[130px] flex-1">
            <label className="label" htmlFor="slot-bet">
              {labels.bet}
            </label>
            <div className="flex items-stretch gap-1">
              <button type="button" className="btn !px-3" onClick={() => bump(-10)} disabled={spinning} aria-label="Decrease bet">
                −
              </button>
              <input
                id="slot-bet"
                inputMode="numeric"
                className="input text-center num"
                value={bet}
                onChange={(e) => setBet(e.target.value.replace(/[^\d]/g, ""))}
                disabled={spinning}
              />
              <button type="button" className="btn !px-3" onClick={() => bump(10)} disabled={spinning} aria-label="Increase bet">
                +
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pb-0.5">
            {[10, 50, 100, 500, 1000].map((v) => (
              <button
                key={v}
                type="button"
                disabled={spinning || v > maxBet}
                onClick={() => setBet(String(v))}
                className="badge hover:border-gold/60 hover:text-gold-bright disabled:opacity-40"
              >
                {fmt(v)}
              </button>
            ))}
            <button
              type="button"
              disabled={spinning}
              onClick={() => setBet(String(maxBet))}
              className="badge hover:border-gold/60 hover:text-gold-bright disabled:opacity-40"
            >
              MAX
            </button>
          </div>

          <button
            type="button"
            onClick={() => spin()}
            disabled={spinning || balance < minBet}
            className="btn btn-primary w-full flex-1 !py-3.5 text-sm sm:w-auto sm:min-w-[190px]"
          >
            {spinning ? "…" : result ? labels.spinAgain : labels.spin}
          </button>
        </div>

        <div className="mt-1.5 flex justify-between">
          <p className="text-[0.65rem] uppercase tracking-[0.16em] text-muted/70">
            {result ? `Last bet ${fmt(lastBet)}` : `Min ${fmt(minBet)} · Max ${fmt(maxBet)}`}
          </p>
          {result && (
            <button
              type="button"
              onClick={() => spin(lastBet)}
              disabled={spinning || lastBet > balance || lastBet < minBet}
              className="text-[0.65rem] uppercase tracking-[0.16em] text-gold/80 hover:text-gold-bright disabled:opacity-40"
            >
              Rebet {fmt(lastBet)} ↻
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
