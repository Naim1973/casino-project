# Crown & Coin

A single-operator, player-run casino for **Parlamentum in-game gold**. Dark navy war-room UI with gold accents, a
double-entry integer ledger, server-only RNG with published odds, and an operator console for deposits, withdrawals,
players and odds.

Not affiliated with Parlamentum. In-game gold only — no cash value.

## What's in this phase

Delivered end to end:

- **Auth** — registration with the exact Parlamentum username (case-insensitive uniqueness), separate bcrypt password,
  18+ gate, httpOnly session cookies, login rate limits, session hashed in the database.
- **Double-entry ledger** — append-only `ledger_transactions` / `ledger_entries`, integer gold, every entry mirrored
  (player / house / withdrawal hold). Database triggers reject UPDATE and DELETE on ledger rows. Cached balance is
  always reconcilable from entries; the dashboard reports integrity.
- **Wallet** — deposit requests matched manually by the operator; withdrawal requests hold gold in a suspense account
  so it cannot be double-spent, then are marked paid or refunded. Reference codes are unique. Thresholds and daily caps.
- **Games** — five-reel slot (5×3, 5 paylines, win highlight), weighted fortune wheel, let-it-ride coin flip with
  cash-out and resumable rounds, and single-decision High-Low with a locked multiplier. Server-side RNG only; the client
  animates a result it did not choose.
- **Odds control** — per-game target RTP, symbol weights / paytable / segment weights / win chance, min/max bet, max
  payout, rolling 24h wager cap, table open/closed. Auto-tune lands the exact theoretical RTP on target. Every change is
  written to the odds audit log and reflected publicly on the game page.
- **Provably fair** — per-player 32-byte server seed, SHA-256 commitment shown before play, HMAC-SHA256 outcome
  derivation from `userId:clientSeed:nonce:block`, seed rotation reveals the previous seed. Each bet stores its seed
  hash, client seed, nonce and config snapshot.
- **Admin console** — pending deposit/withdrawal queues, player list with balances and freeze/ban, ledger search,
  dashboard (total wagered, GGR, liabilities, held withdrawals, open rounds, ledger integrity), odds editor, wallet
  limits, operator action log.
- **Safeguards** — max bet, max payout per bet, daily wager caps, withdrawal review threshold, justified rate limits,
  CSRF tokens bound to the session plus origin checks, bcrypt cost 12, cool-down and self-exclusion, 18+ gate,
  disclaimer.

Not built (see “Next phases”): automated in-game transfer matching, multi-language admin copy (player UI is EN/ES),
and payout reconciliation exports.

## Stack

- Next.js 15 (App Router, server actions, React 19)
- PostgreSQL via `pg` — Neon, Supabase, or any Postgres 14+
- Embedded PGlite when `DATABASE_URL` is unset (zero-config local development, single process)
- Tailwind CSS v4, no UI kit

## Quick start

```bash
cd crown-and-coin
npm install
cp .env.example .env.local
```

Set at least:

```dotenv
SESSION_SECRET=<openssl rand -hex 32>   # required in production
ADMIN_USERNAME=Warden
ADMIN_PASSWORD=<a strong operator password>
```

Then, for actually playing or testing the app:

```bash
npm run preview     # build + serve in production mode, http://localhost:3000
```

Or, while you are editing code:

```bash
npm run dev         # http://localhost:3000
```

The schema is applied idempotently on first request. With no `DATABASE_URL`, data lives in `.data/pglite/`.

### Why `dev` feels slow (and why that is not the app)

Measured on the reference machine with the embedded database:

| | first page | next pages |
| --- | --- | --- |
| `npm run dev` | 10–40 s (one-time compile of that route) | 0.16–0.45 s |
| `npm run preview` | 2–4 s (one-time boot) | 40–190 ms |

Next.js compiles each route the first time you open it in dev, so that first visit is slow; the pages themselves are
not. Use `npm run preview` when you want the real feel — the same build Vercel serves. The only other one-time cost
is the embedded Postgres booting (about 1.5–3 s) plus loading the first route's chunks, once per server process. A
real `DATABASE_URL` makes that first hit near-instant too.

`npm run dev --turbopack` was measured slower than plain `next dev` on this machine for every warm page (1.4–1.9 s vs
0.16–0.45 s), so the default `dev` script stays on webpack.

Fastest way to just play: `npm run build` once, then `npm start` whenever you want it — that serves the existing build
in about a second, with none of the compile cost. Use `npm run preview` (build + start in one step) only after
changing code.

The client bundle is light: 103 kB of shared JS, ~110 kB on the heaviest page, no UI or charting libraries.

Fonts are self-hosted in `public/fonts/` (four woff2 files, ~115 kB total, cached for a year) instead of fetched from
Google Fonts, so first paint never waits on a third-party CDN and the app also renders correctly offline.

Passwords are hashed with bcrypt at cost 10 (`BCRYPT_COST` in `src/lib/security.ts`), which keeps login around 100 ms
instead of ~450 ms. An operator hash created earlier at cost 12 still verifies, just slower, until the password changes.

- Players: `/register` → `/wallet` to deposit → `/` to spin.
- Operator: `/login` with the admin account → `/admin`.
- In development only, if `ADMIN_PASSWORD` is absent, the app creates `Warden / warden-dev-password` and prints a
  warning. In production no operator is created without `ADMIN_PASSWORD`; set it before the first boot.

## Tests

```bash
npm test
```

Runs with Node's test runner through `tsx`:

- **Game math** — tuned RTP targets for all four tables, a 250k-spin Monte Carlo check of the slot formula, payline
  edge cases, sanitizers and call probabilities.
- **Provably fair** — seed format and SHA-256 commitment, deterministic and bounded HMAC floats, nonce/seed/client
  sensitivity.
- **Ledger integration** — boots the real schema in an isolated embedded database, then exercises deposits, bets, a
  withdrawal hold that is paid, one that is refunded, append-only triggers, overdraft rollback and integrity checks.

Ledger tests write to a throwaway `.data/test-ledger-<pid>` directory and never touch your dev data. Tests need
Node 22+ (the repo’s `tsx` dev dependency resolves the TypeScript sources).

## Deploy (Vercel + Neon/Supabase)

1. Create the Postgres database and copy its connection string (include `?sslmode=require`).
2. Set `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `OPERATOR_PAYOUT_NAME` in Vercel.
3. Deploy. The first request applies the schema and seeds the operator and game configs.
4. Log in at `/admin`, open **Odds**, and set your real limits and payout name before announcing the site.

Serverless note: each instance lazily initialises the schema. The DDL is `IF NOT EXISTS` and the operator insert is
guarded by a unique username, so concurrent cold starts are safe; only the first one seeds.

## Ledger model

Accounts are text keys:

| Account | Meaning |
| --- | --- |
| `player:<id>` | player balance (cached in `users.balance`, derived from entries) |
| `house` | the operator’s side of every movement |
| `hold:<withdrawalId>` | gold held while a withdrawal is pending |

Every transaction’s entries sum to zero:

- deposit approved: `house −amount`, `player +amount`
- bet: `player −bet`, `house +bet`, plus `player +payout`, `house −payout`
- withdrawal requested: `player −amount`, `hold +amount`
- withdrawal paid: `hold −amount`, `house +amount`
- withdrawal rejected: `hold −amount`, `player +amount`

Withdrawals are held at request time (not at payout) so the same gold cannot be wagered or requested twice. Marking it
paid releases the hold to the house; rejecting refunds it. That is why the player’s available balance drops when they
request, while the ledger still records a separate paid row when the operator sends gold.

## Odds and RTP

- Slot RTP is exact for the configured paytable: each payline is five independent weighted draws, so
  `P(run of exactly k) = p^k(1−p)` (and `p^5` for five) summed over symbols and multiplied by the payline count.
- Wheel RTP is `Σ(weight × multiplier) / Σweight`.
- Coin flip RTP per flip is `winChance × payoutMultiplier`.
- High-Low RTP is `payoutMultiplier × 120/169` (optimal call against a uniform rank, ties lose).
- Auto-tune solves for the scale factor / zero-segment weight / win chance / payout multiplier that lands on the target RTP; the achieved
  RTP is reported and published. Integer payout rounding means the displayed figure is the true theoretical value of
  the saved configuration, not a promise of short-term results.

## Fairness verification

For a revealed `serverSeed` and published `serverSeedHash`:

```
sha256(serverSeed) == serverSeedHash
floats = HMAC-SHA256(serverSeed, `${userId}:${clientSeed}:${nonce}:${block}`)
float_i = uint32(bytes[4i..4i+4]) / 2^32
```

Slot draws 15 symbols in order (reel by reel, row by row); the wheel uses the first float; the coin flip compares the
first float to `winChance / 100`. The bet row stores the hash, client seed, nonce and config snapshot used, so a seed
rotation cannot rewrite history.

## Project layout

```
src/app                 pages (slot home, games, wallet, help, auth, admin)
src/app/actions         server actions: auth, wallet, bets, admin
src/lib                 db, schema, init, ledger, play engine, config, security, provably fair
src/lib/games           pure game math and RTP tuners (shared with client UI)
src/components          nav, footer, age gate, slot/wheel/coin clients, admin forms, odds tables
```

## Next phases

1. Deposit matching helpers (paste transfer log, fuzzy reference suggestions).
2. Per-player limit editing and deposit/withdrawal CSV export for the operator.
3. Load/perf hardening: pooled connection tuning, cached public odds, structured logs.
4. A bet-verifier page where a player can paste a revealed seed and replay a stored nonce end to end.
