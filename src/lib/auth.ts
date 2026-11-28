import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { q, q1, num } from "./db";
import { csrfTokenFor } from "./security";

export const SESSION_COOKIE = "cc_session";
const SESSION_DAYS = 7;

export type SessionUser = {
  id: number;
  username: string;
  role: "player" | "admin";
  status: "active" | "frozen" | "banned";
  balance: number;
  dailyWagerLimit: number;
  selfExclusionUntil: string | null;
  cooldownUntil: string | null;
  createdAt: string;
  sessionId: string;
};

export function sessionIdForToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

type UserRow = {
  id: unknown;
  username: unknown;
  role: unknown;
  status: unknown;
  balance: unknown;
  daily_wager_limit: unknown;
  self_exclusion_until: unknown;
  cooldown_until: unknown;
  created_at: unknown;
  sid: unknown;
};

function mapUser(row: UserRow): SessionUser {
  const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);
  return {
    id: num(row.id),
    username: String(row.username),
    role: row.role === "admin" ? "admin" : "player",
    status: (row.status as SessionUser["status"]) ?? "active",
    balance: num(row.balance),
    dailyWagerLimit: num(row.daily_wager_limit),
    selfExclusionUntil: iso(row.self_exclusion_until),
    cooldownUntil: iso(row.cooldown_until),
    createdAt: iso(row.created_at) ?? "",
    sessionId: String(row.sid),
  };
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token || token.length < 32) return null;
  const sid = sessionIdForToken(token);
  const row = await q1(
    `SELECT u.id, u.username, u.role, u.status, u.balance, u.daily_wager_limit,
            u.self_exclusion_until, u.cooldown_until, u.created_at, s.id AS sid
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now()`,
    [sid],
  );
  if (!row) return null;
  return mapUser(row as UserRow);
});

export async function createSession(userId: number, ip: string): Promise<void> {
  const token = crypto.randomBytes(32).toString("hex");
  const sid = sessionIdForToken(token);
  await q(
    `INSERT INTO sessions (id, user_id, expires_at, ip)
     VALUES ($1, $2, now() + ($3::text || ' days')::interval, $4)`,
    [sid, userId, String(SESSION_DAYS), ip],
  );
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await q(`DELETE FROM sessions WHERE id = $1`, [sessionIdForToken(token)]);
  }
  store.delete(SESSION_COOKIE);
}

export function csrfFor(user: SessionUser): string {
  return csrfTokenFor(user.sessionId);
}

export async function requireUser(next = "/"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "admin") redirect("/");
  return user;
}

/** Human-readable reason the player cannot wager right now, or null. */
export function playBlock(user: { status: string; selfExclusionUntil: string | null; cooldownUntil: string | null }): string | null {
  if (user.status === "banned") return "This account is banned. Contact the operator.";
  if (user.status === "frozen") return "This account is frozen. Contact the operator.";
  if (user.selfExclusionUntil && new Date(user.selfExclusionUntil) > new Date()) {
    return `Self-exclusion is active until ${new Date(user.selfExclusionUntil).toLocaleString()}.`;
  }
  if (user.cooldownUntil && new Date(user.cooldownUntil) > new Date()) {
    return `Cool-down is active until ${new Date(user.cooldownUntil).toLocaleString()}.`;
  }
  return null;
}
