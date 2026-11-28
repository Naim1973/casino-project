"use server";

import { revalidatePath } from "next/cache";
import { num, q, q1, withTx } from "@/lib/db";
import { getSessionUser, playBlock } from "@/lib/auth";
import { assertCsrf, hitRateLimit } from "@/lib/security";
import { postLedger, holdAccount, playerAccount, HOUSE } from "@/lib/ledger";
import { getWalletSettings } from "@/lib/config";
import { rotateSeed } from "@/lib/play";
import { str, int, type ActionState } from "@/lib/forms";

async function guard(form: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in first." as const, user: null };
  try {
    await assertCsrf(user.sessionId, str(form, "csrf"));
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Security check failed.", user: null };
  }
  return { error: null, user };
}

export async function requestDepositAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, user } = await guard(form);
  if (error || !user) return { error: error ?? "Sign in first." };

  const settings = await getWalletSettings();
  const amount = int(form, "amount");
  const reference = str(form, "reference");

  if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter a whole gold amount." };
  if (amount < settings.minDeposit) return { error: `Minimum deposit is ${settings.minDeposit} gold.` };
  if (amount > settings.maxDeposit) return { error: `Maximum deposit is ${settings.maxDeposit.toLocaleString()} gold.` };
  if (!/^[A-Za-z0-9._-]{3,48}$/.test(reference)) {
    return { error: "Reference must be 3–48 characters: letters, numbers, dot, dash or underscore." };
  }
  if (!(await hitRateLimit(`deposit:${user.id}`, 10, 3600))) {
    return { error: "Too many deposit requests. Try again in an hour." };
  }
  const blocked = playBlock(user);
  if (blocked) return { error: blocked };

  const pending = await q1(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM deposits WHERE user_id = $1 AND status = 'pending'`,
    [user.id],
  );
  if (num(pending?.total) + amount > settings.maxDeposit) {
    return { error: "You already have pending deposits. Wait for the operator to review them." };
  }

  const existing = await q1(`SELECT id FROM deposits WHERE lower(reference) = lower($1)`, [reference]);
  if (existing) return { error: "That reference code was already submitted. Use the in-game transfer ID." };

  try {
    await q(
      `INSERT INTO deposits (user_id, amount, reference, status) VALUES ($1, $2, $3, 'pending')`,
      [user.id, amount, reference],
    );
  } catch {
    return { error: "That reference code was already submitted." };
  }

  revalidatePath("/wallet");
  return { ok: "Deposit submitted. The operator will credit it after matching the in-game transfer." };
}

export async function requestWithdrawalAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, user } = await guard(form);
  if (error || !user) return { error: error ?? "Sign in first." };

  const settings = await getWalletSettings();
  const amount = int(form, "amount");
  const destination = str(form, "destination").slice(0, 80);

  if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter a whole gold amount." };
  if (amount < settings.minWithdrawal) return { error: `Minimum withdrawal is ${settings.minWithdrawal} gold.` };
  if (amount > user.balance) return { error: "That is more than your balance." };
  if (!(await hitRateLimit(`withdraw:${user.id}`, 6, 3600))) {
    return { error: "Too many withdrawal requests. Try again later." };
  }

  return withTx(async (tx) => {
    const locked = await tx.query(`SELECT balance, status FROM users WHERE id = $1 FOR UPDATE`, [user.id]);
    const balance = num(locked.rows[0]?.balance);
    if (balance < amount) return { error: "That is more than your balance." };
    if (locked.rows[0]?.status === "banned") return { error: "This account is banned." };

    const today = await tx.query(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM withdrawals
       WHERE user_id = $1 AND status <> 'rejected' AND created_at > now() - interval '24 hours'`,
      [user.id],
    );
    if (num(today.rows[0]?.total) + amount > settings.maxWithdrawalPerDay) {
      return { error: `That exceeds the ${settings.maxWithdrawalPerDay.toLocaleString()} gold daily withdrawal cap.` };
    }

    const inserted = await tx.query(
      `INSERT INTO withdrawals (user_id, amount, destination, status) VALUES ($1, $2, $3, 'pending') RETURNING id`,
      [user.id, amount, destination || null],
    );
    const withdrawalId = num(inserted.rows[0]?.id);
    await postLedger(tx, {
      kind: "withdrawal_hold",
      userId: user.id,
      memo: `Withdrawal #${withdrawalId} held for review`,
      meta: { withdrawalId, amount },
      entries: [
        { account: playerAccount(user.id), delta: -amount },
        { account: holdAccount(withdrawalId), delta: amount },
      ],
    });
    revalidatePath("/wallet");
    const review = amount >= settings.withdrawalReviewThreshold ? " It will get manual review." : "";
    return { ok: `Withdrawal requested. ${amount.toLocaleString()} gold is held until the operator sends it.${review}` };
  });
}

export async function rotateSeedAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { error, user } = await guard(form);
  if (error || !user) return { error: error ?? "Sign in first." };
  if (!(await hitRateLimit(`seed:${user.id}`, 6, 600))) {
    return { error: "Slow down. Seed rotation is limited to 6 per 10 minutes." };
  }
  const clientSeed = str(form, "clientSeed") || undefined;
  const result = await rotateSeed(user.id, clientSeed);
  revalidatePath("/wallet");
  if ("ok" in result) return { error: result.error };
  return {
    ok: `New seed committed. Previous server seed revealed: ${result.revealed}`,
  };
}
