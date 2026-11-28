import { q, q1, num } from "./db";
import {
  sanitizeSlotConfig,
  slotRtp,
  tuneSlot,
  defaultSlotConfig,
  type SlotConfig,
} from "./games/slot";
import {
  sanitizeWheelConfig,
  wheelRtp,
  tuneWheel,
  defaultWheelConfig,
  type WheelConfig,
} from "./games/wheel";
import {
  sanitizeCoinflipConfig,
  coinflipRtp,
  tuneCoinflip,
  defaultCoinflipConfig,
  type CoinflipConfig,
} from "./games/coinflip";
import {
  sanitizeHighlowConfig,
  highlowRtp,
  tuneHighlow,
  defaultHighlowConfig,
  type HighlowConfig,
} from "./games/highlow";

export type GameKey = "slot" | "wheel" | "coinflip" | "highlow";
export const GAME_KEYS: GameKey[] = ["slot", "wheel", "coinflip", "highlow"];

export type GameSettings = {
  game: GameKey;
  config: SlotConfig | WheelConfig | CoinflipConfig | HighlowConfig;
  targetRtp: number;
  minBet: number;
  maxBet: number;
  maxPayout: number;
  dailyWagerLimit: number;
  enabled: boolean;
  updatedAt: string;
  updatedBy: string | null;
};

export const GAME_META: Record<GameKey, { name: string; href: string; blurb: string }> = {
  slot: { name: "Gilded Reels", href: "/", blurb: "Five reels · five paylines · server-drawn" },
  wheel: { name: "Fortune Wheel", href: "/games/wheel", blurb: "Weighted segments, published odds" },
  coinflip: { name: "Let It Ride", href: "/games/coinflip", blurb: "Double or cash out, flip by flip" },
  highlow: { name: "High-Low", href: "/games/highlow", blurb: "One card, one call — higher or lower" },
};

export function typedConfig(
  game: GameKey,
  raw: unknown,
): SlotConfig | WheelConfig | CoinflipConfig | HighlowConfig {
  switch (game) {
    case "slot":
      return sanitizeSlotConfig(raw);
    case "wheel":
      return sanitizeWheelConfig(raw);
    case "coinflip":
      return sanitizeCoinflipConfig(raw);
    case "highlow":
      return sanitizeHighlowConfig(raw);
  }
}

export function rtpFor(game: GameKey, raw: unknown): number {
  if (game === "slot") return slotRtp(sanitizeSlotConfig(raw));
  if (game === "wheel") return wheelRtp(sanitizeWheelConfig(raw));
  if (game === "highlow") return highlowRtp(sanitizeHighlowConfig(raw));
  return coinflipRtp(sanitizeCoinflipConfig(raw));
}

function mapSettings(row: Record<string, unknown>): GameSettings {
  const game = String(row.game) as GameKey;
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v ? String(v) : "");
  return {
    game,
    config: typedConfig(game, row.config),
    targetRtp: num(row.target_rtp),
    minBet: num(row.min_bet),
    maxBet: num(row.max_bet),
    maxPayout: num(row.max_payout),
    dailyWagerLimit: num(row.daily_wager_limit),
    enabled: row.enabled === true || row.enabled === "t",
    updatedAt: iso(row.updated_at),
    updatedBy: row.updated_by ? String(row.updated_by) : null,
  };
}

export async function getGameSettings(game: GameKey): Promise<GameSettings> {
  const row = await q1(`SELECT * FROM game_configs WHERE game = $1`, [game]);
  if (row) return mapSettings(row);
  return {
    game,
    config:
      game === "slot"
        ? defaultSlotConfig()
        : game === "wheel"
          ? defaultWheelConfig()
          : game === "highlow"
            ? defaultHighlowConfig()
            : defaultCoinflipConfig(),
    targetRtp: 95,
    minBet: 10,
    maxBet: 5000,
    maxPayout: 250000,
    dailyWagerLimit: 100000,
    enabled: true,
    updatedAt: new Date().toISOString(),
    updatedBy: null,
  };
}

export async function getAllGameSettings(): Promise<Record<GameKey, GameSettings>> {
  const rows = await q(`SELECT * FROM game_configs`);
  const map = new Map(rows.map((r) => [String(r.game), mapSettings(r)]));
  return {
    slot: map.get("slot") ?? (await getGameSettings("slot")),
    wheel: map.get("wheel") ?? (await getGameSettings("wheel")),
    coinflip: map.get("coinflip") ?? (await getGameSettings("coinflip")),
    highlow: map.get("highlow") ?? (await getGameSettings("highlow")),
  };
}

export async function saveGameSettings(
  settings: Omit<GameSettings, "updatedAt" | "updatedBy">,
  actor: string,
  summary: string,
): Promise<void> {
  const before = await q1(`SELECT * FROM game_configs WHERE game = $1`, [settings.game]);
  await q(
    `INSERT INTO game_configs (game, config, target_rtp, min_bet, max_bet, max_payout, daily_wager_limit, enabled, updated_at, updated_by)
     VALUES ($1, $2::jsonb, $3, $4, $5, $6, $7, $8, now(), $9)
     ON CONFLICT (game) DO UPDATE SET
       config = EXCLUDED.config,
       target_rtp = EXCLUDED.target_rtp,
       min_bet = EXCLUDED.min_bet,
       max_bet = EXCLUDED.max_bet,
       max_payout = EXCLUDED.max_payout,
       daily_wager_limit = EXCLUDED.daily_wager_limit,
       enabled = EXCLUDED.enabled,
       updated_at = now(),
       updated_by = EXCLUDED.updated_by`,
    [
      settings.game,
      JSON.stringify(settings.config),
      settings.targetRtp,
      settings.minBet,
      settings.maxBet,
      settings.maxPayout,
      settings.dailyWagerLimit,
      settings.enabled,
      actor,
    ],
  );
  await q(
    `INSERT INTO odds_audit (game, actor, summary, before, after)
     VALUES ($1, $2, $3, $4::jsonb, $5::jsonb)`,
    [
      settings.game,
      actor,
      summary,
      before ? JSON.stringify(before) : null,
      JSON.stringify({
        targetRtp: settings.targetRtp,
        minBet: settings.minBet,
        maxBet: settings.maxBet,
        maxPayout: settings.maxPayout,
        dailyWagerLimit: settings.dailyWagerLimit,
        enabled: settings.enabled,
        config: settings.config,
      }),
    ],
  );
}

export function tuneFor(
  game: GameKey,
  cfg: SlotConfig | WheelConfig | CoinflipConfig | HighlowConfig,
  target: number,
) {
  if (game === "slot") return tuneSlot(cfg as SlotConfig, target);
  if (game === "wheel") return tuneWheel(cfg as WheelConfig, target);
  if (game === "highlow") return tuneHighlow(cfg as HighlowConfig, target);
  return tuneCoinflip(cfg as CoinflipConfig, target);
}

export type WalletSettings = {
  minDeposit: number;
  maxDeposit: number;
  minWithdrawal: number;
  withdrawalReviewThreshold: number;
  maxWithdrawalPerDay: number;
  operatorName: string;
  depositNote: string;
};

export const DEFAULT_WALLET_SETTINGS: WalletSettings = {
  minDeposit: 100,
  maxDeposit: 1000000,
  minWithdrawal: 100,
  withdrawalReviewThreshold: 25000,
  maxWithdrawalPerDay: 200000,
  operatorName: process.env.OPERATOR_PAYOUT_NAME?.trim() || "Warden",
  depositNote:
    "Send the gold in-game to the operator, then submit the amount and the exact transfer reference so it can be matched.",
};

export async function getWalletSettings(): Promise<WalletSettings> {
  const row = await q1(`SELECT value FROM settings WHERE key = 'wallet'`);
  if (!row) return DEFAULT_WALLET_SETTINGS;
  try {
    return { ...DEFAULT_WALLET_SETTINGS, ...(row.value as Partial<WalletSettings>) };
  } catch {
    return DEFAULT_WALLET_SETTINGS;
  }
}
