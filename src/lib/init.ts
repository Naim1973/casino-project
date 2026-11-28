import bcrypt from "bcryptjs";
import { backend, qRaw } from "./db";
import { SCHEMA_SQL } from "./schema";
import { DEFAULT_WALLET_SETTINGS, GAME_KEYS, tuneFor, type GameKey } from "./config";
import { defaultSlotConfig } from "./games/slot";
import { defaultWheelConfig } from "./games/wheel";
import { defaultCoinflipConfig } from "./games/coinflip";
import { defaultHighlowConfig } from "./games/highlow";
import { hashServerSeed, newClientSeed, newServerSeed } from "./provably-fair";
import { BCRYPT_COST } from "./security";

const DEFAULTS: Record<GameKey, { config: object; min: number; max: number; cap: number; daily: number }> = {
  slot: { config: defaultSlotConfig(), min: 10, max: 5000, cap: 250000, daily: 100000 },
  wheel: { config: defaultWheelConfig(), min: 10, max: 10000, cap: 500000, daily: 150000 },
  coinflip: { config: defaultCoinflipConfig(), min: 10, max: 10000, cap: 500000, daily: 150000 },
  highlow: { config: defaultHighlowConfig(), min: 10, max: 5000, cap: 250000, daily: 100000 },
};

let running: Promise<void> | null = null;

export async function initDatabase(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const b = await backend();
    await b.exec(SCHEMA_SQL);

    await qRaw(
      `INSERT INTO settings (key, value) VALUES ('wallet', $1::jsonb) ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(DEFAULT_WALLET_SETTINGS)],
    );

    for (const game of GAME_KEYS) {
      const existing = (await qRaw(`SELECT game FROM game_configs WHERE game = $1`, [game]))[0];
      if (existing) continue;
      const d = DEFAULTS[game];
      const tuned = tuneFor(game, d.config as never, 95);
      await qRaw(
        `INSERT INTO game_configs (game, config, target_rtp, min_bet, max_bet, max_payout, daily_wager_limit, enabled, updated_by)
         VALUES ($1, $2::jsonb, 95, $3, $4, $5, $6, TRUE, 'system')
         ON CONFLICT (game) DO NOTHING`,
        [game, JSON.stringify(tuned), d.min, d.max, d.cap, d.daily],
      );
      await qRaw(
        `INSERT INTO odds_audit (game, actor, summary, after) VALUES ($1, 'system', $2, $3::jsonb)`,
        [game, "Initial published configuration", JSON.stringify(tuned)],
      );
    }

    const adminName = (process.env.ADMIN_USERNAME || "Warden").trim();
    const adminPass = process.env.ADMIN_PASSWORD || "";
    const exists = (await qRaw(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`))[0];
    if (!exists) {
      if (!adminPass) {
        if (process.env.NODE_ENV === "production") {
          console.error("[crown-and-coin] ADMIN_PASSWORD is not set; no operator account was created.");
        } else {
          const devPassword = "warden-dev-password";
          await createAdmin(adminName, devPassword);
          console.warn(
            `[crown-and-coin] Dev operator created: "${adminName}" / "${devPassword}". Set ADMIN_PASSWORD to change.`,
          );
        }
      } else {
        await createAdmin(adminName, adminPass);
      }
    }

    const missing = await qRaw(
      `SELECT u.id FROM users u WHERE NOT EXISTS (SELECT 1 FROM player_seeds s WHERE s.user_id = u.id)`,
    );
    for (const row of missing) {
      const seed = newServerSeed();
      await qRaw(
        `INSERT INTO player_seeds (user_id, server_seed, server_seed_hash, client_seed, nonce)
         VALUES ($1, $2, $3, $4, 0)
         ON CONFLICT (user_id) DO NOTHING`,
        [Number(row.id), seed, hashServerSeed(seed), newClientSeed()],
      );
    }
  })();

  try {
    await running;
  } finally {
    running = null;
  }
}

async function createAdmin(username: string, password: string): Promise<void> {
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  await qRaw(
    `INSERT INTO users (username, username_lower, password_hash, role, status, balance)
     VALUES ($1, $2, $3, 'admin', 'active', 0)
     ON CONFLICT (username_lower) DO NOTHING`,
    [username, username.trim().toLowerCase(), hash],
  );
}
