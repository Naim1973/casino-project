export type SlotSymbol = {
  id: string;
  name: string;
  weight: number;
};

export type SlotPayout = { 3: number; 4: number; 5: number };

export type SlotConfig = {
  reels: number;
  rows: number;
  symbols: SlotSymbol[];
  paytable: Record<string, SlotPayout>;
  paylines: number[][];
};

export type SlotWin = {
  line: number;
  symbol: string;
  count: number;
  amount: number;
};

export type SlotResult = {
  grid: string[][]; // grid[reel][row]
  wins: SlotWin[];
  payout: number;
};

export const SLOT_PAYLINES: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
];

export function defaultSlotConfig(): SlotConfig {
  const symbols: SlotSymbol[] = [
    { id: "scroll", name: "Scroll", weight: 22 },
    { id: "goblet", name: "Goblet", weight: 20 },
    { id: "shield", name: "Shield", weight: 18 },
    { id: "sword", name: "Sword", weight: 15 },
    { id: "orb", name: "Orb", weight: 12 },
    { id: "raven", name: "Raven", weight: 7 },
    { id: "crown", name: "Crown", weight: 4 },
    { id: "coin", name: "Coin", weight: 2 },
  ];
  const paytable: Record<string, SlotPayout> = {
    scroll: { 3: 1, 4: 3, 5: 10 },
    goblet: { 3: 1.5, 4: 4, 5: 15 },
    shield: { 3: 2, 4: 6, 5: 25 },
    sword: { 3: 2.5, 4: 8, 5: 40 },
    orb: { 3: 4, 4: 15, 5: 80 },
    raven: { 3: 6, 4: 25, 5: 150 },
    crown: { 3: 12, 4: 60, 5: 400 },
    coin: { 3: 20, 4: 100, 5: 800 },
  };
  return { reels: 5, rows: 3, symbols, paytable, paylines: SLOT_PAYLINES };
}

export function slotWeights(cfg: SlotConfig): { total: number } {
  const total = cfg.symbols.reduce((sum, s) => sum + Math.max(0, s.weight), 0);
  return { total };
}

/** Draws one symbol id from a 0..1 float. */
export function drawSymbol(cfg: SlotConfig, f: number): string {
  const { total } = slotWeights(cfg);
  if (total <= 0) return cfg.symbols[0]?.id ?? "scroll";
  let target = f * total;
  for (const s of cfg.symbols) {
    target -= Math.max(0, s.weight);
    if (target < 0) return s.id;
  }
  return cfg.symbols[cfg.symbols.length - 1].id;
}

export function drawSlot(cfg: SlotConfig, floats: number[]): string[][] {
  const grid: string[][] = [];
  let i = 0;
  for (let reel = 0; reel < cfg.reels; reel++) {
    const column: string[] = [];
    for (let row = 0; row < cfg.rows; row++) {
      column.push(drawSymbol(cfg, floats[i++ % floats.length]));
    }
    grid.push(column);
  }
  return grid;
}

export function evaluateSlot(cfg: SlotConfig, grid: string[][], lineBet: number): SlotResult {
  const wins: SlotWin[] = [];
  cfg.paylines.forEach((line, index) => {
    if (line.length !== cfg.reels) return;
    const symbol = grid[0]?.[line[0]];
    if (!symbol) return;
    let count = 1;
    for (let reel = 1; reel < cfg.reels; reel++) {
      if (grid[reel]?.[line[reel]] === symbol) count++;
      else break;
    }
    if (count >= 3) {
      const mult = cfg.paytable[symbol]?.[count as 3 | 4 | 5] ?? 0;
      if (mult > 0) {
        wins.push({ line: index, symbol, count, amount: Math.round(lineBet * mult) });
      }
    }
  });
  const payout = wins.reduce((sum, w) => sum + w.amount, 0);
  return { grid, wins, payout };
}

/**
 * Exact theoretical RTP (percent) for the configured paytable.
 * Each reel position is an independent weighted draw, so the probability of a
 * run of exactly k identical symbols starting on reel 1 is p^k * (1 - p).
 * Each line wagers bet/lines, so the total wager equals the bet and the line
 * count cancels out of the expected return.
 */
export function slotRtp(cfg: SlotConfig): number {
  const { total } = slotWeights(cfg);
  if (total <= 0 || cfg.paylines.length === 0) return 0;
  let ev = 0;
  for (const symbol of cfg.symbols) {
    const p = Math.max(0, symbol.weight) / total;
    if (p <= 0) continue;
    const pay = cfg.paytable[symbol.id];
    if (!pay) continue;
    ev += (pay[3] ?? 0) * p ** 3 * (1 - p);
    ev += (pay[4] ?? 0) * p ** 4 * (1 - p);
    ev += (pay[5] ?? 0) * p ** 5;
  }
  return ev * 100;
}

/** Scales every payout multiplier so the theoretical RTP lands on `targetPct`. */
export function tuneSlot(cfg: SlotConfig, targetPct: number): SlotConfig {
  const target = Math.min(150, Math.max(5, targetPct));
  const weights = cfg.symbols.map((s) => ({ id: s.id, p: 0 }));
  const { total } = slotWeights(cfg);
  if (total <= 0) return cfg;
  cfg.symbols.forEach((s, i) => {
    weights[i].p = Math.max(0, s.weight) / total;
  });

  const perUnit = (paytable: Record<string, SlotPayout>) => {
    let ev = 0;
    for (const w of weights) {
      const pay = paytable[w.id];
      if (!pay) continue;
      ev += (pay[3] ?? 0) * w.p ** 3 * (1 - w.p);
      ev += (pay[4] ?? 0) * w.p ** 4 * (1 - w.p);
      ev += (pay[5] ?? 0) * w.p ** 5;
    }
    return ev * 100;
  };

  const base = perUnit(cfg.paytable);
  if (base <= 0) return cfg;

  let lo = 0;
  let hi = 5000;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const scaled: Record<string, SlotPayout> = {};
    for (const [key, pay] of Object.entries(cfg.paytable)) {
      scaled[key] = {
        3: Math.round((pay[3] ?? 0) * mid * 100) / 100,
        4: Math.round((pay[4] ?? 0) * mid * 100) / 100,
        5: Math.round((pay[5] ?? 0) * mid * 100) / 100,
      };
    }
    if (perUnit(scaled) < target) lo = mid;
    else hi = mid;
  }
  const factor = (lo + hi) / 2;
  const paytable: Record<string, SlotPayout> = {};
  for (const [key, pay] of Object.entries(cfg.paytable)) {
    paytable[key] = {
      3: Math.max(0, Math.round((pay[3] ?? 0) * factor * 100) / 100),
      4: Math.max(0, Math.round((pay[4] ?? 0) * factor * 100) / 100),
      5: Math.max(0, Math.round((pay[5] ?? 0) * factor * 100) / 100),
    };
  }
  return { ...cfg, paytable };
}

export function sanitizeSlotConfig(input: unknown): SlotConfig {
  const fallback = defaultSlotConfig();
  if (!input || typeof input !== "object") return fallback;
  const raw = input as Partial<SlotConfig>;
  const symbols = Array.isArray(raw.symbols)
    ? raw.symbols
        .filter((s) => s && typeof s.id === "string")
        .map((s) => ({
          id: String(s.id).slice(0, 24),
          name: String(s.name ?? s.id).slice(0, 32),
          weight: Math.max(0, Math.min(10000, Math.round(Number(s.weight) || 0))),
        }))
    : fallback.symbols;
  if (symbols.length < 3) return fallback;

  const paytable: Record<string, SlotPayout> = {};
  for (const s of symbols) {
    const source = (raw.paytable as Record<string, SlotPayout> | undefined)?.[s.id];
    const clamp = (v: unknown) => Math.max(0, Math.min(100000, Math.round((Number(v) || 0) * 100) / 100));
    paytable[s.id] = {
      3: clamp(source?.[3] ?? fallback.paytable[s.id]?.[3] ?? 1),
      4: clamp(source?.[4] ?? fallback.paytable[s.id]?.[4] ?? 2),
      5: clamp(source?.[5] ?? fallback.paytable[s.id]?.[5] ?? 5),
    };
  }

  const paylines = Array.isArray(raw.paylines)
    ? raw.paylines
        .filter((line) => Array.isArray(line) && line.length === 5)
        .map((line) => line.map((row) => Math.max(0, Math.min(2, Math.round(Number(row) || 0)))))
    : fallback.paylines;
  if (!paylines.length) return fallback;

  return {
    reels: 5,
    rows: 3,
    symbols,
    paytable,
    paylines: paylines.slice(0, 10),
  };
}

export function lineBetFor(bet: number, lines: number): number {
  return Math.max(1, Math.floor(bet / Math.max(1, lines)));
}
