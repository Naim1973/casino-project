"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { spinWheel } from "@/app/actions/bets";
import type { WheelConfig } from "@/lib/games/wheel";
import { fmt } from "@/lib/format";

type WheelResponse =
  | {
      ok: true;
      payout: number;
      balance: number;
      segmentIndex: number;
      label: string;
      multiplier: number;
      capped: boolean;
    }
  | { ok: false; error: string };

const COLORS = ["#243049", "#8C6A1E", "#22303F", "#1F5C55", "#2A2438", "#5A2C33", "#33260F", "#173A3A"];

function polar(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)] as const;
}

export function WheelGame({
  config,
  initialBalance,
  initialBet,
  csrf,
  minBet,
  maxBet,
  maxPayout,
  labels,
}: {
  config: WheelConfig;
  initialBalance: number;
  initialBet: number;
  csrf: string;
  minBet: number;
  maxBet: number;
  maxPayout: number;
  labels: { spin: string; spinAgain: string; bet: string; win: string; totalWin: string };
}) {
  const router = useRouter();
  const segments = useMemo(() => config.segments.filter((s) => s.weight > 0), [config.segments]);
  const total = segments.reduce((sum, s) => sum + s.weight, 0) || 1;
  const arcs = useMemo(() => {
    let cursor = 0;
    return segments.map((segment, index) => {
      const span = (segment.weight / total) * 360;
      const start = cursor;
      cursor += span;
      return { ...segment, index, start, span, mid: start + span / 2 };
    });
  }, [segments, total]);

  const [bet, setBet] = useState(String(initialBet));
  const [balance, setBalance] = useState(initialBalance);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<Extract<WheelResponse, { ok: true }> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const betValue = Number(bet.replace(/[^\d]/g, "")) || 0;

  async function spin() {
    if (spinning) return;
    if (!Number.isInteger(betValue) || betValue < minBet || betValue > maxBet) {
      setError(`Bet must be between ${fmt(minBet)} and ${fmt(maxBet)} gold.`);
      return;
    }
    if (betValue > balance) {
      setError("Not enough gold for that bet.");
      return;
    }
    setSpinning(true);
    setError(null);
    setResult(null);

    let res: WheelResponse;
    try {
      res = (await spinWheel(betValue, csrf)) as WheelResponse;
    } catch {
      res = { ok: false, error: "The wheel did not respond. Try again." };
    }

    if (!res.ok) {
      setError(res.error);
      setSpinning(false);
      return;
    }

    const arc = arcs[res.segmentIndex] ?? arcs[0];
    const base = rotation - (rotation % 360);
    const target = base + 360 * 6 + (360 - arc.mid);
    setRotation(target);
    setResult(res);

    window.setTimeout(() => {
      setBalance(res.balance);
      setSpinning(false);
      router.refresh();
    }, 4200);
  }

  return (
    <div className="card card-gold overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
        <div>
          <p className="eyebrow">Weighted wheel</p>
          <h2 className="display mt-1 text-lg text-parchment">Fortune Wheel</h2>
        </div>
        <div className="text-right">
          <p className="eyebrow">Balance</p>
          <p className="num font-display text-lg text-gold-bright">{fmt(balance)}</p>
        </div>
      </div>

      <div className="px-4 pb-2 pt-6">
        <div className="relative mx-auto w-full max-w-[340px]">
          <div className="absolute left-1/2 top-[-10px] z-10 -translate-x-1/2">
            <div className="h-0 w-0 border-x-[9px] border-t-[14px] border-x-transparent border-t-gold-bright drop-shadow-[0_0_8px_rgba(235,198,92,0.8)]" />
          </div>
          <svg viewBox="0 0 200 200" className="w-full">
            <circle cx="100" cy="100" r="97" fill="#0a0f1c" stroke="#273049" strokeWidth="2" />
            <g
              style={{
                transform: `rotate(${rotation}deg)`,
                transformOrigin: "100px 100px",
                transition: spinning ? "transform 4.1s cubic-bezier(0.15, 0.72, 0.12, 1)" : "none",
              }}
            >
              {arcs.map((arc) => {
                const [x1, y1] = polar(100, 100, 92, arc.start);
                const [x2, y2] = polar(100, 100, 92, arc.start + arc.span);
                const large = arc.span > 180 ? 1 : 0;
                const [tx, ty] = polar(100, 100, 66, arc.mid);
                return (
                  <g key={`${arc.label}-${arc.index}`}>
                    <path
                      d={`M100 100 L${x1} ${y1} A92 92 0 ${large} 1 ${x2} ${y2} Z`}
                      fill={COLORS[arc.index % COLORS.length]}
                      stroke="#0a0f1c"
                      strokeWidth="1.2"
                    />
                    <text
                      x={tx}
                      y={ty}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={arc.multiplier === 0 ? "#C98C92" : "#F0E4C4"}
                      fontSize="9.5"
                      fontFamily="Barlow Condensed, sans-serif"
                      letterSpacing="0.5"
                    >
                      {arc.multiplier}×
                    </text>
                  </g>
                );
              })}
            </g>
            <circle cx="100" cy="100" r="19" fill="#0b111d" stroke="#D4A02A" strokeWidth="1.5" />
            <text x="100" y="103" textAnchor="middle" fontSize="8" fill="#EBC65C" fontFamily="Barlow Condensed, sans-serif" letterSpacing="0.5">
              C&amp;C
            </text>
          </svg>
        </div>

        <div className="mt-3 min-h-[2.4rem] text-center" aria-live="polite">
          {error ? (
            <p className="text-sm text-rose-bright">{error}</p>
          ) : result ? (
            <p className="display text-sm text-gold-bright">
              {result.label} · {result.multiplier}× · {labels.totalWin} {fmt(result.payout)}
              {result.capped ? " · capped" : ""}
            </p>
          ) : (
            <p className="text-xs text-muted">Max payout {fmt(maxPayout)} gold</p>
          )}
        </div>
      </div>

      <div className="border-t border-line/70 bg-[#080c15] px-4 py-4">
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label className="label" htmlFor="wheel-bet">
              {labels.bet}
            </label>
            <input
              id="wheel-bet"
              inputMode="numeric"
              className="input num"
              value={bet}
              onChange={(e) => setBet(e.target.value.replace(/[^\d]/g, ""))}
              disabled={spinning}
            />
          </div>
          <div className="flex flex-wrap gap-1.5 pb-1.5">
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
          </div>
          <button
            type="button"
            className="btn btn-primary !py-3 sm:min-w-[150px]"
            onClick={spin}
            disabled={spinning || balance < minBet}
          >
            {spinning ? "…" : result ? labels.spinAgain : labels.spin}
          </button>
        </div>
      </div>
    </div>
  );
}
