"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, q1 } from "@/lib/db";
import { createSession, destroySession, getSessionUser } from "@/lib/auth";
import { BCRYPT_COST, clientIp, hitRateLimit } from "@/lib/security";
import { hashServerSeed, newClientSeed, newServerSeed } from "@/lib/provably-fair";
import { str, type ActionState } from "@/lib/forms";

const DUMMY_HASH = "$2a$12$C6UzMDM.H6dfI/f/IKcEe.d7Fq6r4gJ0Y1l8Q5sVb9QwG9VbPjJjK";

const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.'-]{2,23}$/;

export async function registerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const username = str(form, "username");
  const password = str(form, "password");
  const confirm = str(form, "confirm");
  const adult = form.get("adult") === "on";

  if (!USERNAME_RE.test(username)) {
    return { error: "Use your exact Parlamentum username: 3–24 letters, numbers, spaces, . _ ' or -." };
  }
  if (password.length < 8 || password.length > 200) {
    return { error: "Password must be at least 8 characters." };
  }
  if (password !== confirm) return { error: "Passwords do not match." };
  if (!adult) return { error: "You must confirm you are 18 or older." };

  const ip = await clientIp();
  if (!(await hitRateLimit(`register:${ip}`, 5, 3600))) {
    return { error: "Too many accounts created from this connection. Try again later." };
  }

  const lower = username.toLowerCase();
  const existing = await q1(`SELECT id FROM users WHERE username_lower = $1`, [lower]);
  if (existing) return { error: "That username is already registered. Sign in instead." };

  const hash = await bcrypt.hash(password, BCRYPT_COST);
  let userId = 0;
  try {
    const row = await q1(
      `INSERT INTO users (username, username_lower, password_hash, role, status)
       VALUES ($1, $2, $3, 'player', 'active') RETURNING id`,
      [username, lower, hash],
    );
    userId = Number(row?.id ?? 0);
  } catch {
    return { error: "That username was just taken. Pick another or sign in." };
  }
  if (!userId) return { error: "Could not create the account. Try again." };

  const seed = newServerSeed();
  await q(
    `INSERT INTO player_seeds (user_id, server_seed, server_seed_hash, client_seed, nonce)
     VALUES ($1, $2, $3, $4, 0) ON CONFLICT (user_id) DO NOTHING`,
    [userId, seed, hashServerSeed(seed), newClientSeed()],
  );
  await q(`UPDATE users SET last_login_at = now() WHERE id = $1`, [userId]);

  await createSession(userId, ip);
  const store = await cookies();
  store.set("cc_age", "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/?welcome=1");
}

export async function loginAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const username = str(form, "username");
  const password = str(form, "password");
  const next = str(form, "next") || "/";
  if (!username || !password) return { error: "Enter your username and password." };

  const ip = await clientIp();
  if (!(await hitRateLimit(`login:ip:${ip}`, 20, 300))) {
    return { error: "Too many sign-in attempts. Wait a few minutes." };
  }
  if (!(await hitRateLimit(`login:user:${username.toLowerCase()}`, 8, 300))) {
    return { error: "Too many attempts for that username. Wait a few minutes." };
  }

  const row = await q1(`SELECT id, password_hash, status, role FROM users WHERE username_lower = $1`, [
    username.toLowerCase(),
  ]);
  const hash = row ? String(row.password_hash) : DUMMY_HASH;
  const valid = await bcrypt.compare(password, hash);
  if (!row || !valid) return { error: "Username or password is incorrect." };
  if (row.status === "banned") return { error: "This account is banned." };

  const userId = Number(row.id);
  await q(`UPDATE users SET last_login_at = now() WHERE id = $1`, [userId]);
  await createSession(userId, ip);
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  redirect(safeNext);
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/");
}

export async function ageGateAction(): Promise<void> {
  const store = await cookies();
  store.set("cc_age", "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
}

export async function setLanguageAction(form: FormData): Promise<void> {
  const lang = str(form, "lang") === "es" ? "es" : "en";
  const store = await cookies();
  store.set("cc_lang", lang, {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
}

export async function selfExcludeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in first." };
  const days = Number(str(form, "days"));
  if (![1, 7, 30].includes(days)) return { error: "Choose a valid exclusion period." };
  await q(
    `UPDATE users SET self_exclusion_until = now() + ($2::text || ' days')::interval WHERE id = $1`,
    [user.id, String(days)],
  );
  revalidatePath("/wallet");
  return { ok: `Self-exclusion active for ${days} day${days === 1 ? "" : "s"}. Bets are blocked until it ends.` };
}

export async function cooldownAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Sign in first." };
  const hours = Number(str(form, "hours"));
  if (![1, 24].includes(hours)) return { error: "Choose a valid cool-down period." };
  await q(
    `UPDATE users SET cooldown_until = GREATEST(COALESCE(cooldown_until, now()), now() + ($2::text || ' hours')::interval)
     WHERE id = $1`,
    [user.id, String(hours)],
  );
  revalidatePath("/wallet");
  return { ok: `Cool-down active for ${hours} hour${hours === 1 ? "" : "s"}.` };
}
