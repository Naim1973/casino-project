import type { SlotConfig } from "@/lib/games/slot";
import type { WheelConfig } from "@/lib/games/wheel";
import type { CoinflipConfig } from "@/lib/games/coinflip";
import { RANKS, rankLabel, type HighlowConfig } from "@/lib/games/highlow";
import { fmt, pct, shortDate } from "@/lib/format";
import { GameIcon } from "./GameIcon";

export function OddsCard({
  rtp,
  minBet,
  maxBet,
  maxPayout,
  dailyLimit,
  updatedAt,
  updatedBy,
}: {
  rtp: number;
  minBet: number;
  maxBet: number;
  maxPayout: number;
  dailyLimit: number;
  updatedAt: string;
  updatedBy: string | null;
}) {
  return (
    <div className="card p-5">
      <p className="eyebrow">Published odds</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Theoretical RTP" value={pct(rtp)} tone="gold" />
        <Stat label="House edge" value={pct(Math.max(0, 100 - rtp))} tone="rose" />
        <Stat label="Max bet" value={`${fmt(maxBet)} gold`} />
        <Stat label="Max payout" value={`${fmt(maxPayout)} gold`} />
      </div>
      <div className="thin-bar mt-4" style={{ width: `${Math.min(100, Math.max(0, rtp))}%` }} />
      <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
        Min bet {fmt(minBet)} gold · daily cap {fmt(dailyLimit)} gold. Payout caps apply per bet.
      </p>
      <p className="mt-2 text-[0.65rem] uppercase tracking-[0.16em] text-muted/70">
        Updated {shortDate(updatedAt)} {updatedBy ? `by ${updatedBy}` : ""}
      </p>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "gold" | "rose" }) {
  return (
    <div className="rounded-lg border border-line/70 bg-[#080c15] px-3 py-2">
      <p className="text-[0.6rem] uppercase tracking-[0.16em] text-muted/80">{label}</p>
      <p
        className={`num mt-1 font-display text-base ${
          tone === "gold" ? "text-gold-bright" : tone === "rose" ? "text-rose-bright" : "text-parchment"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export function SlotPaytable({ config }: { config: SlotConfig }) {
  const total = config.symbols.reduce((sum, s) => sum + Math.max(0, s.weight), 0) || 1;
  return (
    <div className="card p-5">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">Payout table</p>
        <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">× line bet</p>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Icon</th>
              <th className="text-right">3</th>
              <th className="text-right">4</th>
              <th className="text-right">5</th>
              <th className="text-right">Draw weight</th>
            </tr>
          </thead>
          <tbody>
            {config.symbols.map((symbol) => (
              <tr key={symbol.id}>
                <td>
                  <span className="flex items-center gap-2">
                    <GameIcon id={symbol.id} className="h-5 w-5" />
                    <span className="text-parchment">{symbol.name}</span>
                  </span>
                </td>
                <td className="num text-right text-muted">{config.paytable[symbol.id]?.[3] ?? 0}×</td>
                <td className="num text-right text-muted">{config.paytable[symbol.id]?.[4] ?? 0}×</td>
                <td className="num text-right text-gold-bright">{config.paytable[symbol.id]?.[5] ?? 0}×</td>
                <td className="num text-right text-muted">{(Math.max(0, symbol.weight) / total) * 100}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function WheelTable({ config }: { config: WheelConfig }) {
  const total = config.segments.reduce((sum, s) => sum + Math.max(0, s.weight), 0) || 1;
  return (
    <div className="card p-5">
      <p className="eyebrow">Segments &amp; weights</p>
      <div className="mt-3 overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Segment</th>
              <th className="text-right">Pays</th>
              <th className="text-right">Chance</th>
            </tr>
          </thead>
          <tbody>
            {config.segments.map((segment, i) => {
              const on = segment.weight > 0;
              return (
                <tr key={`${segment.label}-${i}`} className={on ? "" : "opacity-40"}>
                  <td className="text-parchment">{segment.label}</td>
                  <td className="num text-right text-gold-bright">{segment.multiplier}×</td>
                  <td className="num text-right text-muted">
                    {on ? `${((segment.weight / total) * 100).toFixed(2)}%` : "off"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[0.7rem] text-muted">
        Segment positions are weighted, not equal. The wheel drawing uses the same server-generated floats as every
        other table.
      </p>
    </div>
  );
}

export function HighlowTable({ config }: { config: HighlowConfig }) {
  return (
    <div className="card p-5">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">Call odds</p>
        <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">win chance</p>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Shown card</th>
              <th className="text-right">Higher</th>
              <th className="text-right">Lower</th>
              <th className="text-right">Best</th>
            </tr>
          </thead>
          <tbody>
            {RANKS.map((rank) => {
              const higher = ((14 - rank) / 13) * 100;
              const lower = ((rank - 2) / 13) * 100;
              const best = Math.max(higher, lower);
              return (
                <tr key={rank}>
                  <td className="text-parchment">{rankLabel(rank)}</td>
                  <td className="num text-right text-muted">{higher.toFixed(1)}%</td>
                  <td className="num text-right text-muted">{lower.toFixed(1)}%</td>
                  <td className="num text-right text-gold-bright">{best.toFixed(1)}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
        Even ranks lose (ties go to the house). A win pays {config.payoutMultiplier}× the bet; published RTP assumes the
        better side is called. Cards are drawn with replacement from 13 ranks.
      </p>
    </div>
  );
}

export function CoinflipTable({ config }: { config: CoinflipConfig }) {
  return (
    <div className="card p-5">
      <p className="eyebrow">Round odds</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Stat label="Win chance per flip" value={pct(config.winChance)} tone="gold" />
        <Stat label="Payout per win" value={`${config.stepMultiplier}×`} />
        <Stat label="Max consecutive wins" value={String(config.maxSteps)} />
        <Stat label="Per-flip house edge" value={pct(Math.max(0, 100 - config.winChance * config.stepMultiplier))} tone="rose" />
      </div>
      <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
        Stake is taken when the round starts. Every win multiplies the potential payout; cash out at any point. A single
        losing flip forfeits the stake.
      </p>
    </div>
  );
}
