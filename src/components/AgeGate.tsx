import { ageGateAction } from "@/app/actions/auth";
import { CrownMark } from "./GameIcon";

export function AgeGate() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060b]/97 p-4 backdrop-blur">
      <div className="card card-gold w-full max-w-md p-7 text-center">
        <CrownMark className="mx-auto h-12 w-12" />
        <p className="eyebrow mt-5">Restricted table</p>
        <h1 className="display mt-2 text-2xl text-parchment">You must be 18 or older</h1>
        <div className="rule my-5" />
        <p className="text-sm leading-relaxed text-muted">
          Crown &amp; Coin is a player-run casino for Parlamentum in-game gold. Gold has no cash value and cannot be
          exchanged for money. If gambling stops being fun, close the table.
        </p>
        <form action={ageGateAction} className="mt-6">
          <button type="submit" className="btn btn-primary w-full !py-3">
            I am 18 or older — enter
          </button>
        </form>
        <p className="mt-3 text-[0.65rem] uppercase tracking-[0.18em] text-muted/70">
          Not affiliated with Parlamentum
        </p>
      </div>
    </div>
  );
}
