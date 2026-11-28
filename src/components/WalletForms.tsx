"use client";

import { useActionState } from "react";
import { requestDepositAction, requestWithdrawalAction, rotateSeedAction } from "@/app/actions/wallet";
import { cooldownAction, selfExcludeAction } from "@/app/actions/auth";
import { SubmitButton } from "./SubmitButton";
import { EMPTY_STATE } from "@/lib/forms";
import { fmt } from "@/lib/format";

function Notice({ error, ok }: { error?: string; ok?: string }) {
  if (error) return <p className="rounded-md border border-rose/40 bg-rose/10 px-3 py-2 text-xs text-[#e9a1a6]">{error}</p>;
  if (ok) return <p className="rounded-md border border-teal/40 bg-teal/8 px-3 py-2 text-xs break-words text-[#8fe0d5]">{ok}</p>;
  return null;
}

export function DepositForm({
  csrf,
  min,
  max,
  note,
  operator,
}: {
  csrf: string;
  min: number;
  max: number;
  note: string;
  operator: string;
}) {
  const [state, action] = useActionState(requestDepositAction, EMPTY_STATE);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="csrf" value={csrf} />
      <p className="rounded-md border border-gold/25 bg-gold/5 px-3 py-2 text-xs leading-relaxed text-muted">
        {note} Send to <span className="text-gold-bright">{operator}</span> in-game first.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="dep-amount">
            Amount (gold)
          </label>
          <input id="dep-amount" name="amount" inputMode="numeric" className="input num" placeholder="1000" required />
        </div>
        <div>
          <label className="label" htmlFor="dep-ref">
            Transfer reference
          </label>
          <input
            id="dep-ref"
            name="reference"
            className="input"
            placeholder="e.g. TX-884120"
            required
            minLength={3}
            maxLength={48}
          />
        </div>
      </div>
      <Notice error={state.error} ok={state.ok} />
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">
          Min {fmt(min)} · Max {fmt(max)}
        </p>
        <SubmitButton className="btn btn-primary">Submit deposit</SubmitButton>
      </div>
    </form>
  );
}

export function WithdrawForm({
  csrf,
  min,
  balance,
  threshold,
  maxPerDay,
}: {
  csrf: string;
  min: number;
  balance: number;
  threshold: number;
  maxPerDay: number;
}) {
  const [state, action] = useActionState(requestWithdrawalAction, EMPTY_STATE);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="csrf" value={csrf} />
      <p className="rounded-md border border-line/80 bg-[#080c15] px-3 py-2 text-xs leading-relaxed text-muted">
        Requested gold is held immediately so it cannot be double-spent. The operator sends it in-game and marks it
        paid. Requests of {fmt(threshold)}+ gold get manual review. Daily cap {fmt(maxPerDay)}.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="wd-amount">
            Amount (gold)
          </label>
          <input
            id="wd-amount"
            name="amount"
            inputMode="numeric"
            className="input num"
            placeholder={String(Math.max(min, Math.floor(balance / 2)))}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="wd-dest">
            In-game name / note <span className="normal-case tracking-normal text-muted/60">(optional)</span>
          </label>
          <input id="wd-dest" name="destination" className="input" placeholder="Send to my main" maxLength={80} />
        </div>
      </div>
      <Notice error={state.error} ok={state.ok} />
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">
          Min {fmt(min)} · Available {fmt(balance)}
        </p>
        <SubmitButton className="btn btn-teal">Request withdrawal</SubmitButton>
      </div>
    </form>
  );
}

export function SafetyForm({ csrf, excludedUntil, cooldownUntil }: { csrf: string; excludedUntil: string | null; cooldownUntil: string | null }) {
  const [exState, exAction] = useActionState(selfExcludeAction, EMPTY_STATE);
  const [coolState, coolAction] = useActionState(cooldownAction, EMPTY_STATE);
  const now = Date.now();
  const activeExclusion = excludedUntil && new Date(excludedUntil).getTime() > now;
  const activeCooldown = cooldownUntil && new Date(cooldownUntil).getTime() > now;

  return (
    <div className="space-y-4">
      <form action={coolAction} className="space-y-3">
        <input type="hidden" name="csrf" value={csrf} />
        <p className="text-xs leading-relaxed text-muted">
          Take a short break. Cool-down blocks all bets but keeps your balance intact.
        </p>
        {activeCooldown && (
          <p className="badge badge-rose">Cool-down until {new Date(cooldownUntil!).toLocaleString()}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <select name="hours" className="input !w-auto">
            <option value="1">1 hour</option>
            <option value="24">24 hours</option>
          </select>
          <SubmitButton className="btn btn-ghost !text-[0.7rem]">Start cool-down</SubmitButton>
        </div>
        <Notice error={coolState.error} ok={coolState.ok} />
      </form>

      <div className="rule" />

      <form action={exAction} className="space-y-3">
        <input type="hidden" name="csrf" value={csrf} />
        <p className="text-xs leading-relaxed text-muted">
          Self-exclusion locks betting and deposits for the full period. Withdrawals always remain open.
        </p>
        {activeExclusion && (
          <p className="badge badge-rose">Excluded until {new Date(excludedUntil!).toLocaleString()}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <select name="days" className="input !w-auto">
            <option value="1">1 day</option>
            <option value="7">7 days</option>
            <option value="30">30 days</option>
          </select>
          <SubmitButton className="btn btn-rose !text-[0.7rem]" confirm="Lock betting for the whole period? This cannot be undone.">
            Self-exclude
          </SubmitButton>
        </div>
        <Notice error={exState.error} ok={exState.ok} />
      </form>
    </div>
  );
}

export function SeedForm({
  csrf,
  clientSeed,
  hash,
  nonce,
  previousSeed,
  previousHash,
}: {
  csrf: string;
  clientSeed: string;
  hash: string;
  nonce: number;
  previousSeed: string | null;
  previousHash: string | null;
}) {
  const [state, action] = useActionState(rotateSeedAction, EMPTY_STATE);
  return (
    <div className="space-y-3">
      <div className="rounded-md border border-line/80 bg-[#080c15] p-3">
        <p className="text-[0.6rem] uppercase tracking-[0.16em] text-muted/70">Current commitment (SHA-256)</p>
        <p className="mt-1 break-all font-mono text-[0.7rem] text-gold/80">{hash}</p>
        <p className="mt-2 text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">
          Client seed <span className="text-parchment">{clientSeed}</span> · nonce {fmt(nonce)}
        </p>
      </div>

      <form action={action} className="space-y-2.5">
        <input type="hidden" name="csrf" value={csrf} />
        <label className="label" htmlFor="client-seed">
          Client seed (optional)
        </label>
        <input id="client-seed" name="clientSeed" className="input" defaultValue={clientSeed} maxLength={64} />
        <p className="text-[0.68rem] leading-relaxed text-muted">
          Rotating reveals the old server seed and commits a new hash. Do it before play if you want a seed of your
          choosing mixed in.
        </p>
        <Notice error={state.error} ok={state.ok} />
        <SubmitButton className="btn btn-ghost !text-[0.7rem]">Rotate &amp; reveal previous seed</SubmitButton>
      </form>

      {previousSeed && (
        <div className="rounded-md border border-teal/30 bg-teal/5 p-3">
          <p className="text-[0.6rem] uppercase tracking-[0.16em] text-[#8fe0d5]">Revealed server seed</p>
          <p className="mt-1 break-all font-mono text-[0.7rem] text-[#8fe0d5]">{previousSeed}</p>
          {previousHash && (
            <p className="mt-1 break-all font-mono text-[0.6rem] text-muted/70">hash: {previousHash}</p>
          )}
          <p className="mt-2 text-[0.65rem] text-muted">
            Verify: sha256(seed) must equal the commitment shown before those bets, and each outcome is derived from
            HMAC-SHA256(seed, userId:clientSeed:nonce:block).
          </p>
        </div>
      )}
    </div>
  );
}
