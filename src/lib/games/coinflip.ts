export type CoinflipConfig = {
  winChance: number; // percent, 1–99
  stepMultiplier: number; // payout multiplier per consecutive win
  maxSteps: number;
};

export function defaultCoinflipConfig(): CoinflipConfig {
  return { winChance: 47.5, stepMultiplier: 2, maxSteps: 6 };
}

export function coinflipRtp(cfg: CoinflipConfig): number {
  return (cfg.winChance / 100) * cfg.stepMultiplier * 100;
}

/** Potential payout multiplier after n wins, capped by max steps. */
export function coinflipMultiplier(cfg: CoinflipConfig, steps: number): number {
  return Math.pow(cfg.stepMultiplier, Math.max(0, steps));
}

export function tuneCoinflip(cfg: CoinflipConfig, targetPct: number): CoinflipConfig {
  const target = Math.min(99, Math.max(5, targetPct));
  const mult = Math.max(1, cfg.stepMultiplier);
  const chance = Math.min(99, Math.max(1, Math.round((target / mult) * 10) / 10));
  return { ...cfg, winChance: chance };
}

export function sanitizeCoinflipConfig(input: unknown): CoinflipConfig {
  const fallback = defaultCoinflipConfig();
  if (!input || typeof input !== "object") return fallback;
  const raw = input as Partial<CoinflipConfig>;
  const winChance = Math.max(1, Math.min(99, Math.round((Number(raw.winChance) || fallback.winChance) * 10) / 10));
  const stepMultiplier = Math.max(1.01, Math.min(10, Math.round((Number(raw.stepMultiplier) || 2) * 100) / 100));
  const maxSteps = Math.max(1, Math.min(15, Math.round(Number(raw.maxSteps) || fallback.maxSteps)));
  return { winChance, stepMultiplier, maxSteps };
}
