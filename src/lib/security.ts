import crypto from "node:crypto";
import { headers } from "next/headers";
import { q } from "./db";

/** bcryptjs is pure JS, so cost 12 costs ~450ms per login. 10 is still solid. */
export const BCRYPT_COST = 10;

export function appSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set (16+ characters) in production.");
  }
  return "crown-and-coin-development-secret-do-not-ship";
}

export function hmac(value: string): string {
  return crypto.createHmac("sha256", appSecret()).update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/** CSRF token bound to the current session row id. */
export function csrfTokenFor(sessionId: string): string {
  return hmac(`csrf:${sessionId}`);
}

/**
 * Rejects cross-origin server-action calls and validates the session-bound
 * double-submit token.
 */
export async function assertCsrf(sessionId: string, token: unknown): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) throw new Error("Cross-origin request rejected.");
    } catch (err) {
      if (err instanceof Error && err.message.includes("Cross-origin")) throw err;
      throw new Error("Malformed origin header.");
    }
  }
  if (typeof token !== "string" || !safeEqual(token, csrfTokenFor(sessionId))) {
    throw new Error("Security token expired. Refresh the page and try again.");
  }
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64);
  return (h.get("x-real-ip") ?? "local").slice(0, 64);
}

/**
 * Fixed-window rate limiter backed by Postgres so it survives serverless
 * instances. Returns the number of hits recorded in the window.
 */
export async function hitRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const rows = await q(
    `INSERT INTO rate_limits (key, window_start, count)
     VALUES ($1, now(), 1)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.window_start > now() - ($2::text || ' seconds')::interval
         THEN rate_limits.count + 1 ELSE 1 END,
       window_start = CASE
         WHEN rate_limits.window_start > now() - ($2::text || ' seconds')::interval
         THEN rate_limits.window_start ELSE now() END
     RETURNING count`,
    [key, String(windowSeconds)],
  );
  const count = Number(rows[0]?.count ?? 1);
  return count <= limit;
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}
