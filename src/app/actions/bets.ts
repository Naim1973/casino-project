"use server";

import { getSessionUser } from "@/lib/auth";
import { assertCsrf, hitRateLimit } from "@/lib/security";
import {
  cashOutCoinflip,
  dealHighlow,
  flipCoinflip,
  playSlot,
  playWheel,
  resolveHighlow,
  startCoinflip,
} from "@/lib/play";

export type BetError = { ok: false; error: string };

async function authorize(csrf: string): Promise<{ userId: number } | BetError> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Your session expired. Sign in again." };
  try {
    await assertCsrf(user.sessionId, csrf);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Security check failed." };
  }
  if (!(await hitRateLimit(`bet:${user.id}`, 25, 10))) {
    return { ok: false, error: "You are spinning too fast. Take a breath." };
  }
  return { userId: user.id };
}

export async function spinSlot(bet: number, csrf: string) {
  const auth = await authorize(csrf);
  if ("ok" in auth) return auth;
  return playSlot(auth.userId, bet);
}

export async function spinWheel(bet: number, csrf: string) {
  const auth = await authorize(csrf);
  if ("ok" in auth) return auth;
  return playWheel(auth.userId, bet);
}

export async function startRound(stake: number, csrf: string) {
  const auth = await authorize(csrf);
  if ("ok" in auth) return auth;
  return startCoinflip(auth.userId, stake);
}

export async function flipRound(roundId: number, csrf: string) {
  const auth = await authorize(csrf);
  if ("ok" in auth) return auth;
  return flipCoinflip(auth.userId, roundId);
}

export async function cashRound(roundId: number, csrf: string) {
  const auth = await authorize(csrf);
  if ("ok" in auth) return auth;
  return cashOutCoinflip(auth.userId, roundId);
}

export async function dealHighLowCard(bet: number, csrf: string) {
  const auth = await authorize(csrf);
  if ("ok" in auth) return auth;
  return dealHighlow(auth.userId, bet);
}

export async function resolveHighLowCard(roundId: number, choice: "higher" | "lower", csrf: string) {
  const auth = await authorize(csrf);
  if ("ok" in auth) return auth;
  return resolveHighlow(auth.userId, roundId, choice);
}
