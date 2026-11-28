/**
 * Single-decision High-Low.
 *
 * A card is dealt from a uniform 13-rank deck (2..A) with replacement. The
 * player bets on whether the next card is higher or lower. Equal ranks lose.
 * With optimal play the chance of winning against a shown rank r is
 * max(14 - r, r - 2) / 13, so the exact RTP of a payout multiplier m is
 * m * (120 / 169).
 */
export type HighlowConfig = {
  payoutMultiplier: number; // gross return on a winning bet, e.g. 1.34
};

export type HighlowChoice = "higher" | "lower";

export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;
export const RANK_LABELS: Record<number, string> = {
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "10",
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
};
export const SUITS = ["♠", "♥", "♦", "♣"] as const;

const OPTIMAL_SUM = 120; // sum over ranks of max(higher, lower) outcomes
const DENOM = 169; // 13 * 13

export function defaultHighlowConfig(): HighlowConfig {
  return { payoutMultiplier: 1.34 };
}

export function rankLabel(rank: number): string {
  return RANK_LABELS[rank] ?? String(rank);
}

export function suitGlyph(suit: number): string {
  return SUITS[Math.max(0, Math.min(3, Math.round(suit)))] ?? SUITS[0];
}

export function drawCard(f: number): number {
  return 2 + Math.floor(Math.max(0, Math.min(0.999999, f)) * 13);
}

export function drawSuit(f: number): number {
  return Math.floor(Math.max(0, Math.min(0.999999, f)) * 4);
}

export function highlowWinChance(rank: number, choice: HighlowChoice): number {
  const wins = choice === "higher" ? 14 - rank : rank - 2;
  return (Math.max(0, wins) / 13) * 100;
}

export function highlowRtp(cfg: HighlowConfig): number {
  return cfg.payoutMultiplier * (OPTIMAL_SUM / DENOM) * 100;
}

/** Solves the payout multiplier that lands the optimal-play RTP on target. */
export function tuneHighlow(cfg: HighlowConfig, targetPct: number): HighlowConfig {
  const target = Math.min(150, Math.max(5, targetPct));
  const multiplier = Math.round((target / 100) * (DENOM / OPTIMAL_SUM) * 100) / 100;
  return { ...cfg, payoutMultiplier: Math.max(1, Math.min(100, multiplier)) };
}

export function sanitizeHighlowConfig(input: unknown): HighlowConfig {
  const fallback = defaultHighlowConfig();
  if (!input || typeof input !== "object") return fallback;
  const raw = input as Partial<HighlowConfig>;
  const mult = Number(raw.payoutMultiplier);
  return {
    payoutMultiplier: Number.isFinite(mult)
      ? Math.max(1, Math.min(100, Math.round(mult * 100) / 100))
      : fallback.payoutMultiplier,
  };
}
