"use client";

import { useActionState } from "react";
import {
  approveDepositAction,
  markWithdrawalPaidAction,
  rejectDepositAction,
  rejectWithdrawalAction,
  setPlayerStatusAction,
} from "@/app/actions/admin";
import { SubmitButton } from "./SubmitButton";
import { EMPTY_STATE } from "@/lib/forms";

function Feedback({ error, ok }: { error?: string; ok?: string }) {
  if (error) return <p className="mt-1 text-[0.68rem] text-[#e9a1a6]">{error}</p>;
  if (ok) return <p className="mt-1 text-[0.68rem] text-[#8fe0d5]">{ok}</p>;
  return null;
}

export function DepositActions({ id, csrf }: { id: number; csrf: string }) {
  const [approveState, approve] = useActionState(approveDepositAction, EMPTY_STATE);
  const [rejectState, reject] = useActionState(rejectDepositAction, EMPTY_STATE);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <form action={approve}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="csrf" value={csrf} />
          <SubmitButton className="btn btn-teal !px-2.5 !py-1 !text-[0.62rem]" pendingLabel="…">
            Approve
          </SubmitButton>
        </form>
        <form action={reject} className="flex items-center gap-1">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="csrf" value={csrf} />
          <input name="note" placeholder="reason" className="input !w-24 !px-2 !py-1 !text-[0.7rem]" maxLength={200} />
          <SubmitButton className="btn btn-rose !px-2.5 !py-1 !text-[0.62rem]" pendingLabel="…">
            Reject
          </SubmitButton>
        </form>
      </div>
      <Feedback error={approveState.error ?? rejectState.error} ok={approveState.ok ?? rejectState.ok} />
    </div>
  );
}

export function WithdrawalActions({ id, csrf }: { id: number; csrf: string }) {
  const [payState, pay] = useActionState(markWithdrawalPaidAction, EMPTY_STATE);
  const [rejectState, reject] = useActionState(rejectWithdrawalAction, EMPTY_STATE);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <form action={pay}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="csrf" value={csrf} />
          <SubmitButton className="btn btn-teal !px-2.5 !py-1 !text-[0.62rem]" pendingLabel="…">
            Mark paid
          </SubmitButton>
        </form>
        <form action={reject} className="flex items-center gap-1">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="csrf" value={csrf} />
          <input name="note" placeholder="reason" className="input !w-24 !px-2 !py-1 !text-[0.7rem]" maxLength={200} />
          <SubmitButton className="btn btn-rose !px-2.5 !py-1 !text-[0.62rem]" pendingLabel="…">
            Reject &amp; refund
          </SubmitButton>
        </form>
      </div>
      <Feedback error={payState.error ?? rejectState.error} ok={payState.ok ?? rejectState.ok} />
    </div>
  );
}

export function PlayerStatusForm({
  playerId,
  csrf,
  status,
}: {
  playerId: number;
  csrf: string;
  status: string;
}) {
  const [state, action] = useActionState(setPlayerStatusAction, EMPTY_STATE);
  return (
    <div>
      <form action={action} className="flex flex-wrap gap-1">
        <input type="hidden" name="playerId" value={playerId} />
        <input type="hidden" name="csrf" value={csrf} />
        {status !== "active" && (
          <button name="status" value="active" type="submit" className="btn btn-ghost !px-2 !py-1 !text-[0.6rem]">
            Restore
          </button>
        )}
        {status !== "frozen" && (
          <button name="status" value="frozen" type="submit" className="btn btn-ghost !px-2 !py-1 !text-[0.6rem]">
            Freeze
          </button>
        )}
        {status !== "banned" && (
          <button name="status" value="banned" type="submit" className="btn btn-rose !px-2 !py-1 !text-[0.6rem]">
            Ban
          </button>
        )}
      </form>
      <Feedback error={state.error} ok={state.ok} />
    </div>
  );
}
