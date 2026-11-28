import { num, q, q1, withTx, type Queryable } from "./db";
import { balanceOf, HOUSE, playerAccount, postLedger } from "./ledger";
import { getGameSettings, type GameSettings } from "./config";
import { deriveFloats, hashServerSeed, newClientSeed, newServerSeed } from "./provably-fair";
import { playBlock } from "./auth";
import {
  drawSlot,
  evaluateSlot,
  lineBetFor,
  type SlotConfig,
  type SlotResult,
} from "./games/slot";
import { drawWheel, type WheelConfig } from "./games/wheel";
import { coinflipMultiplier, type CoinflipConfig } from "./games/coinflip";
import { drawCard, drawSuit, type HighlowChoice, type HighlowConfig } from "./games/highlow";

export type PlayError = { ok: false; error: string };
export type SlotPlay = {
  ok: true;
  game: "slot";
  bet: number;
  payout: number;
  balance: number;
  grid: string[][];
  wins: SlotResult["wins"];
  lineBet: number;
  capped: boolean;
  nonce: number;
  seedHash: string;
  clientSeed: string;
};
export type WheelPlay = {
  ok: true;
  game: "wheel";
  bet: number;
  payout: number;
  balance: number;
  segmentIndex: number;
  label: string;
  multiplier: number;
  capped: boolean;
  nonce: number;
  seedHash: string;
};
export type CoinStart = {
  ok: true;
  game: "coinflip";
  roundId: number;
  stake: number;
  potential: number;
  balance: number;
  steps: number;
  status: "active";
};
export type CoinFlip = {
  ok: true;
  game: "coinflip";
  roundId: number;
  win: boolean;
  steps: number;
  potential: number;
  balance: number;
  status: "active" | "cashed" | "lost";
  autoCashed: boolean;
  nonce: number;
};
export type CoinCash = {
  ok: true;
  game: "coinflip";
  roundId: number;
  payout: number;
  balance: number;
  status: "cashed";
  steps: number;
};

export type ActiveRound = {
  id: number;
  stake: number;
  steps: number;
  potential: number;
  status: "active";
  flips: { nonce: number; win: boolean; potential: number }[];
};

type UserRow = {
  id: number;
  status: string;
  balance: number;
  daily_wager_limit: number;
  self_exclusion_until: string | null;
  cooldown_until: string | null;
};

function mapIso(v: unknown): string | null {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

async function lockUser(tx: Queryable, userId: number): Promise<UserRow> {
  const res = await tx.query(
    `SELECT id, status, balance, daily_wager_limit, self_exclusion_until, cooldown_until
     FROM users WHERE id = $1 FOR UPDATE`,
    [userId],
  );
  const row = res.rows[0];
  if (!row) throw new Error("Account not found.");
  return {
    id: num(row.id),
    status: String(row.status),
    balance: num(row.balance),
    daily_wager_limit: num(row.daily_wager_limit),
    self_exclusion_until: mapIso(row.self_exclusion_until),
    cooldown_until: mapIso(row.cooldown_until),
  };
}

type SeedRow = { server_seed: string; client_seed: string; nonce: number; server_seed_hash: string };

async function lockSeed(tx: Queryable, userId: number): Promise<SeedRow> {
  const res = await tx.query(
    `SELECT server_seed, client_seed, nonce, server_seed_hash FROM player_seeds WHERE user_id = $1 FOR UPDATE`,
    [userId],
  );
  let row = res.rows[0];
  if (!row) {
    const seed = newServerSeed();
    const inserted = await tx.query(
      `INSERT INTO player_seeds (user_id, server_seed, server_seed_hash, client_seed, nonce)
       VALUES ($1, $2, $3, $4, 0)
       ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
       RETURNING server_seed, client_seed, nonce, server_seed_hash`,
      [userId, seed, hashServerSeed(seed), newClientSeed()],
    );
    row = inserted.rows[0];
  }
  return {
    server_seed: String(row.server_seed),
    client_seed: String(row.client_seed),
    nonce: num(row.nonce),
    server_seed_hash: String(row.server_seed_hash),
  };
}

async function bumpNonce(tx: Queryable, userId: number): Promise<void> {
  await tx.query(`UPDATE player_seeds SET nonce = nonce + 1 WHERE user_id = $1`, [userId]);
}

async function wageredToday(tx: Queryable, userId: number, game: string): Promise<number> {
  if (game === "coinflip") {
    const row = await tx.query(
      `SELECT COALESCE(SUM(stake), 0) AS total FROM coinflip_rounds
       WHERE user_id = $1 AND created_at > now() - interval '24 hours'`,
      [userId],
    );
    return num(row.rows[0]?.total);
  }
  if (game === "highlow") {
    const row = await tx.query(
      `SELECT COALESCE(SUM(bet), 0) AS total FROM highlow_rounds
       WHERE user_id = $1 AND created_at > now() - interval '24 hours'`,
      [userId],
    );
    return num(row.rows[0]?.total);
  }
  const row = await tx.query(
    `SELECT COALESCE(SUM(bet), 0) AS total FROM bets
     WHERE user_id = $1 AND game = $2 AND created_at > now() - interval '24 hours'`,
    [userId, game],
  );
  return num(row.rows[0]?.total);
}

function checkBet(user: UserRow, settings: GameSettings, bet: number): PlayError | null {
  const blocked = playBlock({
    status: user.status,
    selfExclusionUntil: user.self_exclusion_until,
    cooldownUntil: user.cooldown_until,
  });
  if (blocked) return { ok: false, error: blocked };
  if (!settings.enabled) return { ok: false, error: "This table is closed right now." };
  if (!Number.isFinite(bet) || !Number.isSafeInteger(bet) || bet <= 0) {
    return { ok: false, error: "Enter a whole gold amount." };
  }
  if (bet < settings.minBet) return { ok: false, error: `Minimum bet is ${settings.minBet} gold.` };
  if (bet > settings.maxBet) return { ok: false, error: `Maximum bet is ${settings.maxBet} gold.` };
  if (bet > user.balance) return { ok: false, error: "Not enough gold for that bet." };
  return null;
}

async function dailyBlock(tx: Queryable, user: UserRow, settings: GameSettings, bet: number): Promise<PlayError | null> {
  const used = await wageredToday(tx, user.id, settings.game);
  const cap = Math.min(user.daily_wager_limit, settings.dailyWagerLimit);
  if (used + bet > cap) {
    return {
      ok: false,
      error: `Daily wager limit reached (${used.toLocaleString()} of ${cap.toLocaleString()} gold in the last 24h).`,
    };
  }
  return null;
}

export async function playSlot(userId: number, rawBet: number): Promise<SlotPlay | PlayError> {
  const settings = await getGameSettings("slot");
  const cfg = settings.config as SlotConfig;
  const bet = Math.floor(Number(rawBet));

  const seedHash = await q1(`SELECT server_seed_hash FROM player_seeds WHERE user_id = $1`, [userId]);
  if (!seedHash) return { ok: false, error: "Provably fair seed missing. Reload the page." };

  return withTx(async (tx) => {
    const user = await lockUser(tx, userId);
    const bad = checkBet(user, settings, bet);
    if (bad) return bad;
    const limit = await dailyBlock(tx, user, settings, bet);
    if (limit) return limit;

    const seed = await lockSeed(tx, userId);
    const cells = cfg.reels * cfg.rows;
    const floats = deriveFloats(seed.server_seed, seed.client_seed, userId, seed.nonce, cells + 4);
    const grid = drawSlot(cfg, floats);
    const lineBet = lineBetFor(bet, cfg.paylines.length);
    const evaluated = evaluateSlot(cfg, grid, lineBet);
    const payout = Math.min(evaluated.payout, settings.maxPayout);

    await postLedger(tx, {
      kind: "bet",
      userId,
      memo: `Gilded Reels · ${bet} gold`,
      meta: { game: "slot", bet, payout, nonce: seed.nonce },
      entries: [
        { account: playerAccount(userId), delta: -bet },
        { account: HOUSE, delta: bet },
        { account: playerAccount(userId), delta: payout },
        { account: HOUSE, delta: -payout },
      ],
    });

    await tx.query(
      `INSERT INTO bets (user_id, game, bet, payout, outcome, server_seed_hash, client_seed, nonce, config_snapshot)
       VALUES ($1, 'slot', $2, $3, $4::jsonb, $5, $6, $7, $8::jsonb)`,
      [
        userId,
        bet,
        payout,
        JSON.stringify({ grid, wins: evaluated.wins, lineBet, capped: payout !== evaluated.payout }),
        seed.server_seed_hash,
        seed.client_seed,
        seed.nonce,
        JSON.stringify({ paytable: cfg.paytable, weights: cfg.symbols.map((s) => s.weight), maxPayout: settings.maxPayout }),
      ],
    );
    await bumpNonce(tx, userId);
    const balance = await balanceOf(tx, userId);

    return {
      ok: true,
      game: "slot",
      bet,
      payout,
      balance,
      grid,
      wins: evaluated.wins,
      lineBet,
      capped: payout !== evaluated.payout,
      nonce: seed.nonce,
      seedHash: seed.server_seed_hash,
      clientSeed: seed.client_seed,
    };
  });
}

export async function playWheel(userId: number, rawBet: number): Promise<WheelPlay | PlayError> {
  const settings = await getGameSettings("wheel");
  const cfg = settings.config as WheelConfig;
  const bet = Math.floor(Number(rawBet));

  return withTx(async (tx) => {
    const user = await lockUser(tx, userId);
    const bad = checkBet(user, settings, bet);
    if (bad) return bad;
    const limit = await dailyBlock(tx, user, settings, bet);
    if (limit) return limit;

    const seed = await lockSeed(tx, userId);
    const floats = deriveFloats(seed.server_seed, seed.client_seed, userId, seed.nonce, 2);
    const drawn = drawWheel(cfg, floats[0]);
    const rawPayout = Math.round(bet * drawn.segment.multiplier);
    const payout = Math.min(rawPayout, settings.maxPayout);

    await postLedger(tx, {
      kind: "bet",
      userId,
      memo: `Fortune Wheel · ${bet} gold`,
      meta: { game: "wheel", bet, payout, nonce: seed.nonce },
      entries: [
        { account: playerAccount(userId), delta: -bet },
        { account: HOUSE, delta: bet },
        { account: playerAccount(userId), delta: payout },
        { account: HOUSE, delta: -payout },
      ],
    });

    await tx.query(
      `INSERT INTO bets (user_id, game, bet, payout, outcome, server_seed_hash, client_seed, nonce, config_snapshot)
       VALUES ($1, 'wheel', $2, $3, $4::jsonb, $5, $6, $7, $8::jsonb)`,
      [
        userId,
        bet,
        payout,
        JSON.stringify({
          segmentIndex: drawn.index,
          label: drawn.segment.label,
          multiplier: drawn.segment.multiplier,
          capped: payout !== rawPayout,
        }),
        seed.server_seed_hash,
        seed.client_seed,
        seed.nonce,
        JSON.stringify({ segments: cfg.segments, maxPayout: settings.maxPayout }),
      ],
    );
    await bumpNonce(tx, userId);
    const balance = await balanceOf(tx, userId);

    return {
      ok: true,
      game: "wheel",
      bet,
      payout,
      balance,
      segmentIndex: drawn.index,
      label: drawn.segment.label,
      multiplier: drawn.segment.multiplier,
      capped: payout !== rawPayout,
      nonce: seed.nonce,
      seedHash: seed.server_seed_hash,
    };
  });
}

export async function getActiveRound(userId: number): Promise<ActiveRound | null> {
  const row = await q1(
    `SELECT id, stake, steps, potential, flips FROM coinflip_rounds WHERE user_id = $1 AND status = 'active' ORDER BY id DESC LIMIT 1`,
    [userId],
  );
  if (!row) return null;
  const flips = Array.isArray(row.flips) ? (row.flips as ActiveRound["flips"]) : [];
  return {
    id: num(row.id),
    stake: num(row.stake),
    steps: num(row.steps),
    potential: num(row.potential),
    status: "active",
    flips,
  };
}

export async function startCoinflip(userId: number, rawStake: number): Promise<CoinStart | PlayError> {
  const settings = await getGameSettings("coinflip");
  const cfg = settings.config as CoinflipConfig;
  const stake = Math.floor(Number(rawStake));

  return withTx(async (tx) => {
    const user = await lockUser(tx, userId);
    const bad = checkBet(user, settings, stake);
    if (bad) return bad;
    const limit = await dailyBlock(tx, user, settings, stake);
    if (limit) return limit;

    const active = await tx.query(
      `SELECT id FROM coinflip_rounds WHERE user_id = $1 AND status = 'active' FOR UPDATE`,
      [userId],
    );
    if (active.rows.length > 0) {
      return { ok: false as const, error: "You already have a round in progress. Cash out or finish it first." };
    }

    const seed = await lockSeed(tx, userId);
    await postLedger(tx, {
      kind: "stake",
      userId,
      memo: `Let It Ride stake · ${stake} gold`,
      meta: { game: "coinflip", stake, round: "open" },
      entries: [
        { account: playerAccount(userId), delta: -stake },
        { account: HOUSE, delta: stake },
      ],
    });
    const inserted = await tx.query(
      `INSERT INTO coinflip_rounds (user_id, stake, steps, multiplier, potential, status, server_seed_hash, client_seed)
       VALUES ($1, $2, 0, 1, $2, 'active', $3, $4) RETURNING id`,
      [userId, stake, seed.server_seed_hash, seed.client_seed],
    );
    const balance = await balanceOf(tx, userId);
    return {
      ok: true,
      game: "coinflip",
      roundId: num(inserted.rows[0]?.id),
      stake,
      potential: stake,
      balance,
      steps: 0,
      status: "active",
    };
  });
}

export async function flipCoinflip(userId: number, roundId: number): Promise<CoinFlip | PlayError> {
  const settings = await getGameSettings("coinflip");
  const cfg = settings.config as CoinflipConfig;

  return withTx(async (tx) => {
    const user = await lockUser(tx, userId);
    const blocked = playBlock({
      status: user.status,
      selfExclusionUntil: user.self_exclusion_until,
      cooldownUntil: user.cooldown_until,
    });
    if (blocked) return { ok: false, error: blocked };

    const roundRes = await tx.query(
      `SELECT id, stake, steps, potential, flips, status FROM coinflip_rounds
       WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [roundId, userId],
    );
    const round = roundRes.rows[0];
    if (!round) return { ok: false, error: "Round not found." };
    if (String(round.status) !== "active") return { ok: false, error: "That round is already closed." };

    const seed = await lockSeed(tx, userId);
    const stake = num(round.stake);
    const steps = num(round.steps);
    // Defensive: stop a round that already reached the published cap.
    const existingPot = num(round.potential);
    if (existingPot >= settings.maxPayout) {
      return { ok: false, error: "Maximum payout reached. Cash out to bank it." };
    }

    const floats = deriveFloats(seed.server_seed, seed.client_seed, userId, seed.nonce, 1);
    const win = floats[0] < cfg.winChance / 100;
    const flips = Array.isArray(round.flips) ? [...(round.flips as object[])] : [];
    const nextSteps = steps + 1;
    const rawPotential = Math.round(stake * coinflipMultiplier(cfg, nextSteps));
    const potential = Math.min(rawPotential, settings.maxPayout);
    const autoCash = win && (nextSteps >= cfg.maxSteps || potential >= settings.maxPayout);

    flips.push({ nonce: seed.nonce, float: Number(floats[0].toFixed(6)), win, potential });

    if (!win) {
      await tx.query(
        `UPDATE coinflip_rounds SET status = 'lost', steps = $2, flips = $3::jsonb, potential = 0, closed_at = now() WHERE id = $1`,
        [roundId, nextSteps, JSON.stringify(flips)],
      );
      await tx.query(
        `INSERT INTO bets (user_id, game, bet, payout, outcome, server_seed_hash, client_seed, nonce, config_snapshot)
         VALUES ($1, 'coinflip', $2, 0, $3::jsonb, $4, $5, $6, $7::jsonb)`,
        [
          userId,
          stake,
          JSON.stringify({ result: "lost", steps: nextSteps, flips, potential: 0 }),
          seed.server_seed_hash,
          seed.client_seed,
          seed.nonce,
          JSON.stringify({ winChance: cfg.winChance, stepMultiplier: cfg.stepMultiplier, maxSteps: cfg.maxSteps }),
        ],
      );
      await bumpNonce(tx, userId);
      return {
        ok: true,
        game: "coinflip",
        roundId,
        win: false,
        steps: nextSteps,
        potential: 0,
        balance: await balanceOf(tx, userId),
        status: "lost" as const,
        autoCashed: false,
        nonce: seed.nonce,
      };
    }

    if (autoCash) {
      await postLedger(tx, {
        kind: "payout",
        userId,
        memo: `Let It Ride payout · ${potential} gold`,
        meta: { game: "coinflip", payout: potential, roundId },
        entries: [
          { account: playerAccount(userId), delta: potential },
          { account: HOUSE, delta: -potential },
        ],
      });
      await tx.query(
        `UPDATE coinflip_rounds SET status = 'cashed', steps = $2, multiplier = $3, potential = $4, flips = $5::jsonb, closed_at = now() WHERE id = $1`,
        [roundId, nextSteps, nextSteps === 0 ? 1 : Math.pow(cfg.stepMultiplier, nextSteps), potential, JSON.stringify(flips)],
      );
      await tx.query(
        `INSERT INTO bets (user_id, game, bet, payout, outcome, server_seed_hash, client_seed, nonce, config_snapshot)
         VALUES ($1, 'coinflip', $2, $3, $4::jsonb, $5, $6, $7, $8::jsonb)`,
        [
          userId,
          stake,
          potential,
          JSON.stringify({ result: "auto-cashed", steps: nextSteps, flips, potential }),
          seed.server_seed_hash,
          seed.client_seed,
          seed.nonce,
          JSON.stringify({ winChance: cfg.winChance, stepMultiplier: cfg.stepMultiplier, maxSteps: cfg.maxSteps }),
        ],
      );
      await bumpNonce(tx, userId);
      return {
        ok: true,
        game: "coinflip",
        roundId,
        win: true,
        steps: nextSteps,
        potential,
        balance: await balanceOf(tx, userId),
        status: "cashed" as const,
        autoCashed: true,
        nonce: seed.nonce,
      };
    }

    await tx.query(
      `UPDATE coinflip_rounds SET steps = $2, multiplier = $3, potential = $4, flips = $5::jsonb WHERE id = $1`,
      [roundId, nextSteps, Math.pow(cfg.stepMultiplier, nextSteps), potential, JSON.stringify(flips)],
    );
    await bumpNonce(tx, userId);
    return {
      ok: true,
      game: "coinflip",
      roundId,
      win: true,
      steps: nextSteps,
      potential,
      balance: await balanceOf(tx, userId),
      status: "active" as const,
      autoCashed: false,
      nonce: seed.nonce,
    };
  });
}

export async function cashOutCoinflip(userId: number, roundId: number): Promise<CoinCash | PlayError> {
  const settings = await getGameSettings("coinflip");
  const cfg = settings.config as CoinflipConfig;

  return withTx(async (tx) => {
    const user = await lockUser(tx, userId);
    const roundRes = await tx.query(
      `SELECT id, stake, steps, potential, flips, status FROM coinflip_rounds WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [roundId, userId],
    );
    const round = roundRes.rows[0];
    if (!round) return { ok: false, error: "Round not found." };
    if (String(round.status) !== "active") return { ok: false, error: "That round is already closed." };

    const seed = await lockSeed(tx, userId);
    const stake = num(round.stake);
    const steps = num(round.steps);
    if (steps < 1) return { ok: false, error: "Win at least one flip before cashing out." };

    const payout = Math.min(settings.maxPayout, num(round.potential));
    await postLedger(tx, {
      kind: "payout",
      userId,
      memo: `Let It Ride cash out · ${payout} gold`,
      meta: { game: "coinflip", payout, roundId },
      entries: [
        { account: playerAccount(userId), delta: payout },
        { account: HOUSE, delta: -payout },
      ],
    });
    await tx.query(
      `UPDATE coinflip_rounds SET status = 'cashed', closed_at = now() WHERE id = $1`,
      [roundId],
    );
    const flips = Array.isArray(round.flips) ? round.flips : [];
    await tx.query(
      `INSERT INTO bets (user_id, game, bet, payout, outcome, server_seed_hash, client_seed, nonce, config_snapshot)
       VALUES ($1, 'coinflip', $2, $3, $4::jsonb, $5, $6, $7, $8::jsonb)`,
      [
        userId,
        stake,
        payout,
        JSON.stringify({ result: "cashed", steps, flips, potential: payout }),
        seed.server_seed_hash,
        seed.client_seed,
        seed.nonce,
        JSON.stringify({ winChance: cfg.winChance, stepMultiplier: cfg.stepMultiplier, maxSteps: cfg.maxSteps }),
      ],
    );
    await bumpNonce(tx, userId);
    return {
      ok: true,
      game: "coinflip",
      roundId,
      payout,
      balance: await balanceOf(tx, userId),
      status: "cashed" as const,
      steps,
    };
  });
}

export type HighlowDeal = {
  ok: true;
  game: "highlow";
  roundId: number;
  bet: number;
  card: number;
  suit: number;
  multiplier: number;
  balance: number;
};

export type HighlowResolve = {
  ok: true;
  game: "highlow";
  roundId: number;
  bet: number;
  card: number;
  suit: number;
  nextCard: number;
  nextSuit: number;
  choice: HighlowChoice;
  win: boolean;
  tie: boolean;
  payout: number;
  multiplier: number;
  balance: number;
};

export type OpenHighlow = {
  id: number;
  bet: number;
  card: number;
  suit: number;
  multiplier: number;
};

export async function getOpenHighlow(userId: number): Promise<OpenHighlow | null> {
  const row = await q1(
    `SELECT id, bet, card, suit, multiplier FROM highlow_rounds
     WHERE user_id = $1 AND status = 'open' ORDER BY id DESC LIMIT 1`,
    [userId],
  );
  if (!row) return null;
  return {
    id: num(row.id),
    bet: num(row.bet),
    card: num(row.card),
    suit: num(row.suit),
    multiplier: num(row.multiplier),
  };
}

export async function dealHighlow(userId: number, rawBet: number): Promise<HighlowDeal | PlayError> {
  const settings = await getGameSettings("highlow");
  const cfg = settings.config as HighlowConfig;
  const bet = Math.floor(Number(rawBet));

  return withTx(async (tx) => {
    const user = await lockUser(tx, userId);
    const bad = checkBet(user, settings, bet);
    if (bad) return bad;
    const limit = await dailyBlock(tx, user, settings, bet);
    if (limit) return limit;

    const open = await tx.query(
      `SELECT id FROM highlow_rounds WHERE user_id = $1 AND status = 'open' FOR UPDATE`,
      [userId],
    );
    if (open.rows.length > 0) {
      return { ok: false as const, error: "Settle your open card before dealing another." };
    }

    const seed = await lockSeed(tx, userId);
    const floats = deriveFloats(seed.server_seed, seed.client_seed, userId, seed.nonce, 4);
    const card = drawCard(floats[0]);
    const suit = drawSuit(floats[1]);

    await postLedger(tx, {
      kind: "stake",
      userId,
      memo: `High-Low stake · ${bet} gold`,
      meta: { game: "highlow", card },
      entries: [
        { account: playerAccount(userId), delta: -bet },
        { account: HOUSE, delta: bet },
      ],
    });

    const inserted = await tx.query(
      `INSERT INTO highlow_rounds (user_id, bet, card, suit, multiplier, status, server_seed_hash, client_seed)
       VALUES ($1, $2, $3, $4, $5, 'open', $6, $7) RETURNING id`,
      [userId, bet, card, suit, cfg.payoutMultiplier, seed.server_seed_hash, seed.client_seed],
    );
    await bumpNonce(tx, userId);

    return {
      ok: true,
      game: "highlow",
      roundId: num(inserted.rows[0]?.id),
      bet,
      card,
      suit,
      multiplier: cfg.payoutMultiplier,
      balance: await balanceOf(tx, userId),
    };
  });
}

export async function resolveHighlow(
  userId: number,
  roundId: number,
  rawChoice: string,
): Promise<HighlowResolve | PlayError> {
  const settings = await getGameSettings("highlow");
  const choice: HighlowChoice | null = rawChoice === "higher" ? "higher" : rawChoice === "lower" ? "lower" : null;
  if (!choice) return { ok: false, error: "Choose higher or lower." };

  return withTx(async (tx) => {
    const user = await lockUser(tx, userId);
    const blocked = playBlock({
      status: user.status,
      selfExclusionUntil: user.self_exclusion_until,
      cooldownUntil: user.cooldown_until,
    });
    if (blocked) return { ok: false, error: blocked };

    const roundRes = await tx.query(
      `SELECT id, bet, card, suit, multiplier, status FROM highlow_rounds
       WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [roundId, userId],
    );
    const round = roundRes.rows[0];
    if (!round) return { ok: false, error: "Card not found." };
    if (String(round.status) !== "open") return { ok: false, error: "That card is already settled." };

    const seed = await lockSeed(tx, userId);
    const floats = deriveFloats(seed.server_seed, seed.client_seed, userId, seed.nonce, 2);
    const nextCard = drawCard(floats[0]);
    const nextSuit = drawSuit(floats[1]);
    const card = num(round.card);
    const bet = num(round.bet);
    const multiplier = num(round.multiplier);
    const tie = nextCard === card;
    const win = choice === "higher" ? nextCard > card : nextCard < card;
    const payout = win ? Math.min(settings.maxPayout, Math.round(bet * multiplier)) : 0;

    await tx.query(
      `UPDATE highlow_rounds SET next_card = $2, next_suit = $3, choice = $4, status = $5, closed_at = now()
       WHERE id = $1`,
      [roundId, nextCard, nextSuit, choice, win ? "won" : "lost"],
    );

    if (payout > 0) {
      await postLedger(tx, {
        kind: "payout",
        userId,
        memo: `High-Low win · ${payout} gold`,
        meta: { game: "highlow", roundId, payout },
        entries: [
          { account: playerAccount(userId), delta: payout },
          { account: HOUSE, delta: -payout },
        ],
      });
    }

    await tx.query(
      `INSERT INTO bets (user_id, game, bet, payout, outcome, server_seed_hash, client_seed, nonce, config_snapshot)
       VALUES ($1, 'highlow', $2, $3, $4::jsonb, $5, $6, $7, $8::jsonb)`,
      [
        userId,
        bet,
        payout,
        JSON.stringify({
          card,
          suit: num(round.suit),
          nextCard,
          nextSuit,
          choice,
          win,
          tie,
          multiplier,
        }),
        seed.server_seed_hash,
        seed.client_seed,
        seed.nonce,
        JSON.stringify({ payoutMultiplier: multiplier, maxPayout: settings.maxPayout }),
      ],
    );
    await bumpNonce(tx, userId);

    return {
      ok: true,
      game: "highlow",
      roundId,
      bet,
      card,
      suit: num(round.suit),
      nextCard,
      nextSuit,
      choice,
      win,
      tie,
      payout,
      multiplier,
      balance: await balanceOf(tx, userId),
    };
  });
}

export async function rotateSeed(userId: number, clientSeed?: string): Promise<{ revealed: string; hash: string } | PlayError> {
  return withTx(async (tx) => {
    const seed = await lockSeed(tx, userId);
    const next = newServerSeed();
    const nextClient = (clientSeed ?? "").trim().slice(0, 64);
    const client = /^[A-Za-z0-9 _.:-]{1,64}$/.test(nextClient) ? nextClient : seed.client_seed;
    await tx.query(
      `UPDATE player_seeds
       SET previous_server_seed = server_seed, previous_hash = server_seed_hash,
           server_seed = $2, server_seed_hash = $3, client_seed = $4, nonce = 0, rotated_at = now()
       WHERE user_id = $1`,
      [userId, next, hashServerSeed(next), client],
    );
    return { revealed: seed.server_seed, hash: hashServerSeed(next) };
  });
}

export async function ledgerForUser(userId: number, limit = 25): Promise<
  { id: number; kind: string; delta: number; memo: string | null; createdAt: string }[]
> {
    const rows = await q(
    `SELECT l.id, t.kind, t.memo, t.created_at, l.delta
     FROM ledger_entries l JOIN ledger_transactions t ON t.id = l.tx_id
     WHERE l.account = $1 ORDER BY l.id DESC LIMIT $2`,
    [playerAccount(userId), limit],
  );
  return rows.map((r) => ({
    id: num(r.id),
    kind: String(r.kind),
    delta: num(r.delta),
    memo: r.memo ? String(r.memo) : null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
}
