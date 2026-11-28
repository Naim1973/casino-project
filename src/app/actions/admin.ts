"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { num, q, q1, withTx } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { assertCsrf } from "@/lib/security";
import { postLedger, holdAccount, playerAccount, HOUSE } from "@/lib/ledger";
import {
  getGameSettings,
  saveGameSettings,
  typedConfig,
  tuneFor,
  rtpFor,
  GAME_KEYS,
  type GameKey,
  DEFAULT_WALLET_SETTINGS,
  getWalletSettings,
} from "@/lib/config";
import type { SlotConfig } from "@/lib/games/slot";
import type { WheelConfig } from "@/lib/games/wheel";
import { str, int, type ActionState } from "@/lib/forms";

async function guard(form: FormData) {
  const admin = await requireAdmin();
  try {
    await assertCsrf(admin.sessionId, str(form, "csrf"));
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Security check failed.", admin: null };
  }
  return { error: null, admin };
}

async function audit(actor: string, action: string, target: string, detail: unknown) {
  await q(
    `INSERT INTO audit_log (actor, action, target, detail) VALUES ($1, $2, $3, $4::jsonb)`,
    [actor, action, target, JSON.stringify(detail)],
  );
}

export async function approveDepositAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, admin } = await guard(form);
  if (error || !admin) return { error: error ?? "Operator access required." };
  const id = int(form, "id");
  if (!Number.isFinite(id)) return { error: "Bad deposit id." };

  const outcome = await withTx(async (tx) => {
    const dep = await tx.query(`SELECT id, user_id, amount, status, reference FROM deposits WHERE id = $1 FOR UPDATE`, [id]);
    const row = dep.rows[0];
    if (!row) return { error: "Deposit not found." };
    if (String(row.status) !== "pending") return { error: "That deposit was already handled." };
    const userId = num(row.user_id);
    const amount = num(row.amount);
    await tx.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [userId]);
    await postLedger(tx, {
      kind: "deposit",
      userId,
      memo: `Deposit #${id} confirmed (ref ${String(row.reference)})`,
      meta: { depositId: id, reference: String(row.reference) },
      entries: [
        { account: HOUSE, delta: -amount },
        { account: playerAccount(userId), delta: amount },
      ],
    });
    await tx.query(
      `UPDATE deposits SET status = 'approved', decided_at = now(), decided_by = $2,
         note = COALESCE(note, 'Matched in-game transfer') WHERE id = $1`,
      [id, admin.username],
    );
    return { ok: `Deposit #${id} credited with ${amount.toLocaleString()} gold.` };
  });

  if ("ok" in outcome) {
    await audit(admin.username, "deposit.approve", `deposit:${id}`, { outcome: outcome.ok });
    revalidatePath("/admin/deposits");
    revalidatePath("/admin");
    redirect(`/admin/deposits?ok=${encodeURIComponent(outcome.ok ?? "Deposit approved.")}`);
  }
  return outcome;
}

export async function rejectDepositAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, admin } = await guard(form);
  if (error || !admin) return { error: error ?? "Operator access required." };
  const id = int(form, "id");
  const note = str(form, "note").slice(0, 200);
  if (!Number.isFinite(id)) return { error: "Bad deposit id." };

  const row = await q1(`SELECT status FROM deposits WHERE id = $1`, [id]);
  if (!row) return { error: "Deposit not found." };
  if (String(row.status) !== "pending") return { error: "That deposit was already handled." };

  await q(
    `UPDATE deposits SET status = 'rejected', decided_at = now(), decided_by = $2, note = $3 WHERE id = $1`,
    [id, admin.username, note || "No matching in-game transfer"],
  );
  await audit(admin.username, "deposit.reject", `deposit:${id}`, { note });
  revalidatePath("/admin/deposits");
  revalidatePath("/admin");
  redirect(`/admin/deposits?ok=${encodeURIComponent(`Deposit #${id} rejected.`)}`);
}

export async function markWithdrawalPaidAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, admin } = await guard(form);
  if (error || !admin) return { error: error ?? "Operator access required." };
  const id = int(form, "id");
  if (!Number.isFinite(id)) return { error: "Bad withdrawal id." };

  const outcome = await withTx(async (tx) => {
    const wd = await tx.query(`SELECT id, user_id, amount, status FROM withdrawals WHERE id = $1 FOR UPDATE`, [id]);
    const row = wd.rows[0];
    if (!row) return { error: "Withdrawal not found." };
    if (String(row.status) !== "pending") return { error: "That withdrawal was already handled." };
    const amount = num(row.amount);
    await postLedger(tx, {
      kind: "withdrawal",
      userId: num(row.user_id),
      memo: `Withdrawal #${id} paid in-game`,
      meta: { withdrawalId: id, amount },
      entries: [
        { account: holdAccount(id), delta: -amount },
        { account: HOUSE, delta: amount },
      ],
    });
    await tx.query(
      `UPDATE withdrawals SET status = 'paid', decided_at = now(), decided_by = $2,
         note = COALESCE(note, 'Sent in-game') WHERE id = $1`,
      [id, admin.username],
    );
    return { ok: `Withdrawal #${id} marked paid (${amount.toLocaleString()} gold).` };
  });

  if ("ok" in outcome) {
    await audit(admin.username, "withdrawal.paid", `withdrawal:${id}`, { outcome: outcome.ok });
    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin");
    redirect(`/admin/withdrawals?ok=${encodeURIComponent(outcome.ok ?? "Withdrawal marked paid.")}`);
  }
  return outcome;
}

export async function rejectWithdrawalAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, admin } = await guard(form);
  if (error || !admin) return { error: error ?? "Operator access required." };
  const id = int(form, "id");
  const note = str(form, "note").slice(0, 200);
  if (!Number.isFinite(id)) return { error: "Bad withdrawal id." };

  const outcome = await withTx(async (tx) => {
    const wd = await tx.query(`SELECT id, user_id, amount, status FROM withdrawals WHERE id = $1 FOR UPDATE`, [id]);
    const row = wd.rows[0];
    if (!row) return { error: "Withdrawal not found." };
    if (String(row.status) !== "pending") return { error: "That withdrawal was already handled." };
    const amount = num(row.amount);
    await postLedger(tx, {
      kind: "withdrawal_refund",
      userId: num(row.user_id),
      memo: `Withdrawal #${id} rejected, gold returned`,
      meta: { withdrawalId: id, amount },
      entries: [
        { account: holdAccount(id), delta: -amount },
        { account: playerAccount(num(row.user_id)), delta: amount },
      ],
    });
    await tx.query(
      `UPDATE withdrawals SET status = 'rejected', decided_at = now(), decided_by = $2, note = $3 WHERE id = $1`,
      [id, admin.username, note || "Rejected by operator"],
    );
    return { ok: `Withdrawal #${id} rejected and refunded.` };
  });

  if ("ok" in outcome) {
    await audit(admin.username, "withdrawal.reject", `withdrawal:${id}`, { note });
    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin");
    redirect(`/admin/withdrawals?ok=${encodeURIComponent(outcome.ok ?? "Withdrawal rejected and refunded.")}`);
  }
  return outcome;
}

export async function setPlayerStatusAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, admin } = await guard(form);
  if (error || !admin) return { error: error ?? "Operator access required." };
  const playerId = int(form, "playerId");
  const status = str(form, "status");
  if (!["active", "frozen", "banned"].includes(status)) return { error: "Unknown status." };
  const row = await q1(`SELECT id, username, role FROM users WHERE id = $1`, [playerId]);
  if (!row) return { error: "Player not found." };
  if (row.role === "admin") return { error: "You cannot change an operator account from here." };

  await q(`UPDATE users SET status = $2 WHERE id = $1`, [playerId, status]);
  await audit(admin.username, `player.${status}`, `user:${playerId}`, { username: row.username });
  revalidatePath("/admin/players");
  return { ok: `${String(row.username)} is now ${status}.` };
}

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

export async function saveOddsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, admin } = await guard(form);
  if (error || !admin) return { error: error ?? "Operator access required." };
  const game = str(form, "game") as GameKey;
  if (!GAME_KEYS.includes(game)) return { error: "Unknown game." };

  const current = await getGameSettings(game);
  const targetRtp = Math.max(5, Math.min(150, Number(str(form, "targetRtp")) || current.targetRtp));
  const minBet = clampInt(str(form, "minBet"), 1, 1_000_000_000, current.minBet);
  const maxBet = clampInt(str(form, "maxBet"), minBet, 1_000_000_000, current.maxBet);
  const maxPayout = clampInt(str(form, "maxPayout"), maxBet, 100_000_000_000, current.maxPayout);
  const dailyWagerLimit = clampInt(str(form, "dailyWagerLimit"), maxBet, 100_000_000_000, current.dailyWagerLimit);
  const enabled = form.get("enabled") === "on";
  const autoTune = form.get("autoTune") === "on";

  let raw: unknown = current.config;

  if (game === "slot") {
    const base = current.config as SlotConfig;
    const symbols = base.symbols.map((s) => {
      const weight = Number(str(form, `symbol_${s.id}`));
      return {
        ...s,
        weight: Number.isFinite(weight) ? Math.max(0, Math.min(10000, Math.round(weight))) : s.weight,
      };
    });
    const paytable: SlotConfig["paytable"] = {};
    for (const s of base.symbols) {
      const pick = (k: 3 | 4 | 5) => {
        const v = Number(str(form, `pay_${s.id}_${k}`));
        return Number.isFinite(v) ? Math.max(0, Math.min(100000, Math.round(v * 100) / 100)) : base.paytable[s.id]?.[k] ?? 0;
      };
      paytable[s.id] = { 3: pick(3), 4: pick(4), 5: pick(5) };
    }
    if (!symbols.some((s) => s.weight > 0)) return { error: "At least one symbol needs a weight above zero." };
    raw = { ...base, symbols, paytable };
  } else if (game === "wheel") {
    const base = current.config as WheelConfig;
    const segments = base.segments.map((seg, i) => {
      const weight = Number(str(form, `seg_weight_${i}`));
      const mult = Number(str(form, `seg_mult_${i}`));
      const label = str(form, `seg_label_${i}`) || seg.label;
      return {
        label: label.slice(0, 24),
        weight: Number.isFinite(weight) ? Math.max(0, Math.min(100000, Math.round(weight))) : seg.weight,
        multiplier: Number.isFinite(mult) ? Math.max(0, Math.min(1000, Math.round(mult * 100) / 100)) : seg.multiplier,
      };
    });
    if (!segments.some((s) => s.weight > 0)) return { error: "At least one segment needs a weight above zero." };
    raw = { segments };
  } else if (game === "highlow") {
    const mult = Number(str(form, "payoutMultiplier"));
    raw = {
      payoutMultiplier: Number.isFinite(mult) ? Math.max(1, Math.min(100, Math.round(mult * 100) / 100)) : 1.34,
    };
  } else {
    const winChance = Number(str(form, "winChance"));
    const stepMultiplier = Number(str(form, "stepMultiplier"));
    const maxSteps = Number(str(form, "maxSteps"));
    raw = {
      winChance: Number.isFinite(winChance) ? Math.max(1, Math.min(99, Math.round(winChance * 10) / 10)) : 47.5,
      stepMultiplier: Number.isFinite(stepMultiplier) ? Math.max(1.01, Math.min(10, stepMultiplier)) : 2,
      maxSteps: Number.isFinite(maxSteps) ? Math.max(1, Math.min(15, Math.round(maxSteps))) : 6,
    };
  }

  let config = typedConfig(game, raw);
  if (autoTune) config = tuneFor(game, config, targetRtp);

  const rtp = rtpFor(game, config);
  await saveGameSettings(
    {
      game,
      config,
      targetRtp,
      minBet,
      maxBet,
      maxPayout,
      dailyWagerLimit,
      enabled,
    },
    admin.username,
    `${autoTune ? "Auto-tuned" : "Manual"} odds update · theoretical RTP ${rtp.toFixed(2)}%`,
  );

  revalidatePath("/admin/odds");
  revalidatePath("/");
  revalidatePath("/games/wheel");
  revalidatePath("/games/coinflip");
  return {
    ok: `${game} updated. Theoretical RTP is now ${rtp.toFixed(2)}% (target ${targetRtp}%).`,
  };
}

export async function saveWalletSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, admin } = await guard(form);
  if (error || !admin) return { error: error ?? "Operator access required." };
  const current = await getWalletSettings();
  const next = {
    minDeposit: clampInt(str(form, "minDeposit"), 1, 1_000_000_000, current.minDeposit),
    maxDeposit: clampInt(str(form, "maxDeposit"), 1, 100_000_000_000, current.maxDeposit),
    minWithdrawal: clampInt(str(form, "minWithdrawal"), 1, 1_000_000_000, current.minWithdrawal),
    withdrawalReviewThreshold: clampInt(
      str(form, "withdrawalReviewThreshold"),
      0,
      100_000_000_000,
      current.withdrawalReviewThreshold,
    ),
    maxWithdrawalPerDay: clampInt(str(form, "maxWithdrawalPerDay"), 1, 100_000_000_000, current.maxWithdrawalPerDay),
    operatorName: (str(form, "operatorName") || DEFAULT_WALLET_SETTINGS.operatorName).slice(0, 40),
    depositNote: (str(form, "depositNote") || DEFAULT_WALLET_SETTINGS.depositNote).slice(0, 400),
  };
  await q(
    `INSERT INTO settings (key, value, updated_at) VALUES ('wallet', $1::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify(next)],
  );
  await audit(admin.username, "wallet.settings", "settings:wallet", next);
  revalidatePath("/admin/settings");
  revalidatePath("/wallet");
  return { ok: "Wallet limits saved." };
}
