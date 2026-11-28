"use client";

import { useActionState } from "react";
import { saveWalletSettingsAction } from "@/app/actions/admin";
import { EMPTY_STATE } from "@/lib/forms";
import { SubmitButton } from "./SubmitButton";

export function AdminSettingsForm({
  csrf,
  settings,
}: {
  csrf: string;
  settings: {
    minDeposit: number;
    maxDeposit: number;
    minWithdrawal: number;
    withdrawalReviewThreshold: number;
    maxWithdrawalPerDay: number;
    operatorName: string;
    depositNote: string;
  };
}) {
  const [state, action] = useActionState(saveWalletSettingsAction, EMPTY_STATE);

  return (
    <form action={action} className="card p-5">
      <input type="hidden" name="csrf" value={csrf} />
      <p className="eyebrow">Wallet limits</p>
      <h3 className="display mt-1 text-lg text-parchment">Deposits, withdrawals &amp; review</h3>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Min deposit" name="minDeposit" defaultValue={settings.minDeposit} />
        <Field label="Max deposit (per pending request)" name="maxDeposit" defaultValue={settings.maxDeposit} />
        <Field label="Min withdrawal" name="minWithdrawal" defaultValue={settings.minWithdrawal} />
        <Field
          label="Manual review threshold"
          name="withdrawalReviewThreshold"
          defaultValue={settings.withdrawalReviewThreshold}
        />
        <Field label="Max withdrawal / 24h" name="maxWithdrawalPerDay" defaultValue={settings.maxWithdrawalPerDay} />
        <div>
          <label className="label" htmlFor="sett-operator">
            Payout name shown to players
          </label>
          <input
            id="sett-operator"
            name="operatorName"
            defaultValue={settings.operatorName}
            maxLength={40}
            className="input !py-1.5 !text-xs"
          />
        </div>
      </div>

      <div className="mt-3">
        <label className="label" htmlFor="sett-note">
          Deposit instructions
        </label>
        <textarea
          id="sett-note"
          name="depositNote"
          defaultValue={settings.depositNote}
          rows={3}
          maxLength={400}
          className="input !text-xs"
        />
      </div>

      {state.error && (
        <p className="mt-3 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 text-xs text-[#e9a1a6]">{state.error}</p>
      )}
      {state.ok && (
        <p className="mt-3 rounded-md border border-teal/40 bg-teal/8 px-3 py-2 text-xs text-[#8fe0d5]">{state.ok}</p>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-4">
        <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted/70">Applied instantly to player wallet</p>
        <SubmitButton className="btn btn-primary">Save limits</SubmitButton>
      </div>
    </form>
  );
}

function Field({ label, name, defaultValue }: { label: string; name: string; defaultValue: number }) {
  return (
    <div>
      <label className="label" htmlFor={`sett-${name}`}>
        {label}
      </label>
      <input
        id={`sett-${name}`}
        name={name}
        type="number"
        min="0"
        defaultValue={defaultValue}
        className="input num !py-1.5 !text-xs"
      />
    </div>
  );
}
