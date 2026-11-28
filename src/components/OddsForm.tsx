"use client";

import { useActionState } from "react";
import { saveOddsAction } from "@/app/actions/admin";
import { EMPTY_STATE } from "@/lib/forms";
import { SubmitButton } from "./SubmitButton";
import { fmt, pct } from "@/lib/format";
import { GameIcon } from "./GameIcon";
import type { SlotConfig } from "@/lib/games/slot";
import type { WheelConfig } from "@/lib/games/wheel";
import type { CoinflipConfig } from "@/lib/games/coinflip";
import type { HighlowConfig } from "@/lib/games/highlow";

type Settings = {
  game: "slot" | "wheel" | "coinflip" | "highlow";
  config: SlotConfig | WheelConfig | CoinflipConfig | HighlowConfig;
  targetRtp: number;
  minBet: number;
  maxBet: number;
  maxPayout: number;
  dailyWagerLimit: number;
  enabled: boolean;
};

export function OddsForm({
  settings,
  csrf,
  currentRtp,
  title,
}: {
  settings: Settings;
  csrf: string;
  currentRtp: number;
  title: string;
}) {
  const [state, action] = useActionState(saveOddsAction, EMPTY_STATE);

  return (
    <form action={action} className="card p-5">
      <input type="hidden" name="game" value={settings.game} />
      <input type="hidden" name="csrf" value={csrf} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">{settings.game} table</p>
          <h3 className="display mt-1 text-lg text-parchment">{title}</h3>
        </div>
        <div className="text-right">
          <p className="text-[0.6rem] uppercase tracking-[0.16em] text-muted/70">current RTP</p>
          <p className="num font-display text-lg text-gold-bright">{pct(currentRtp)}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Field label="Target RTP %" name="targetRtp" defaultValue={settings.targetRtp} step="0.01" />
        <Field label="Min bet" name="minBet" defaultValue={settings.minBet} />
        <Field label="Max bet" name="maxBet" defaultValue={settings.maxBet} />
        <Field label="Max payout / bet" name="maxPayout" defaultValue={settings.maxPayout} />
        <Field label="Daily wager cap" name="dailyWagerLimit" defaultValue={settings.dailyWagerLimit} />
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="enabled" defaultChecked={settings.enabled} className="accent-[#D4A02A]" />
          Table open for bets
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="autoTune" className="accent-[#D4A02A]" />
          Auto-tune odds to target RTP on save
        </label>
      </div>

      <div className="mt-5">
        {settings.game === "slot" && <SlotFields config={settings.config as SlotConfig} />}
        {settings.game === "wheel" && <WheelFields config={settings.config as WheelConfig} />}
        {settings.game === "coinflip" && <CoinflipFields config={settings.config as CoinflipConfig} />}
        {settings.game === "highlow" && <HighlowFields config={settings.config as HighlowConfig} />}
      </div>

      {state.error && (
        <p className="mt-3 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 text-xs text-[#e9a1a6]">{state.error}</p>
      )}
      {state.ok && (
        <p className="mt-3 rounded-md border border-teal/40 bg-teal/8 px-3 py-2 text-xs text-[#8fe0d5]">{state.ok}</p>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line/60 pt-4">
        <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">
          Changes are logged with timestamp and operator name
        </p>
        <SubmitButton className="btn btn-primary">Save odds</SubmitButton>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  defaultValue,
  step,
}: {
  label: string;
  name: string;
  defaultValue: number;
  step?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={`odds-${name}`}>
        {label}
      </label>
      <input
        id={`odds-${name}`}
        name={name}
        type="number"
        step={step ?? "1"}
        min="0"
        defaultValue={defaultValue}
        className="input num !py-1.5 !text-xs"
      />
    </div>
  );
}

function SlotFields({ config }: { config: SlotConfig }) {
  const total = config.symbols.reduce((sum, s) => sum + s.weight, 0) || 1;
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Weight</th>
            <th>Draw %</th>
            <th>3× line</th>
            <th>4× line</th>
            <th>5× line</th>
          </tr>
        </thead>
        <tbody>
          {config.symbols.map((s) => (
            <tr key={s.id}>
              <td>
                <span className="flex items-center gap-2 text-parchment">
                  <GameIcon id={s.id} className="h-5 w-5" />
                  {s.name}
                </span>
              </td>
              <td>
                <input
                  name={`symbol_${s.id}`}
                  type="number"
                  min="0"
                  defaultValue={s.weight}
                  className="input num !w-20 !py-1 !text-xs"
                />
              </td>
              <td className="num text-muted">{((s.weight / total) * 100).toFixed(2)}%</td>
              {([3, 4, 5] as const).map((k) => (
                <td key={k}>
                  <input
                    name={`pay_${s.id}_${k}`}
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={config.paytable[s.id]?.[k] ?? 0}
                    className="input num !w-24 !py-1 !text-xs"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[0.68rem] text-muted">
        {config.paylines.length} paylines · payouts are multiples of the line bet ({fmt(1)} line unit). Weights are
        relative; only their ratios matter.
      </p>
    </div>
  );
}

function WheelFields({ config }: { config: WheelConfig }) {
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Segment label</th>
            <th>Weight</th>
            <th>Pays × stake</th>
            <th className="text-right">Visible</th>
          </tr>
        </thead>
        <tbody>
          {config.segments.map((segment, i) => (
            <tr key={`${segment.label}-${i}`}>
              <td>
                <input
                  name={`seg_label_${i}`}
                  defaultValue={segment.label}
                  maxLength={24}
                  className="input !w-36 !py-1 !text-xs"
                />
              </td>
              <td>
                <input
                  name={`seg_weight_${i}`}
                  type="number"
                  min="0"
                  defaultValue={segment.weight}
                  className="input num !w-24 !py-1 !text-xs"
                />
              </td>
              <td>
                <input
                  name={`seg_mult_${i}`}
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={segment.multiplier}
                  className="input num !w-24 !py-1 !text-xs"
                />
              </td>
              <td className="text-right">
                <span className={`badge ${segment.weight > 0 ? "badge-teal" : ""}`}>
                  {segment.weight > 0 ? "on wheel" : "hidden"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[0.68rem] text-muted">
        Set weight to 0 to remove a segment. Auto-tune adjusts the largest zero-payout segment to hit the target RTP.
      </p>
    </div>
  );
}

function HighlowFields({ config }: { config: HighlowConfig }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Payout multiplier ×" name="payoutMultiplier" defaultValue={config.payoutMultiplier} step="0.01" />
      <p className="self-end text-[0.68rem] leading-relaxed text-muted">
        Gross return on a winning call. Auto-tune solves this against the exact optimal-play win chance (ties lose).
      </p>
    </div>
  );
}

function CoinflipFields({ config }: { config: CoinflipConfig }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Win chance %" name="winChance" defaultValue={config.winChance} step="0.1" />
      <Field label="Payout per win ×" name="stepMultiplier" defaultValue={config.stepMultiplier} step="0.01" />
      <Field label="Max flips" name="maxSteps" defaultValue={config.maxSteps} />
    </div>
  );
}
