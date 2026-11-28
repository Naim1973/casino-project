import Link from "next/link";
import { getWalletSettings } from "@/lib/config";
import { fmt, pct } from "@/lib/format";

export default async function HelpPage() {
  const wallet = await getWalletSettings();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <p className="eyebrow">The rulebook</p>
      <h1 className="display mt-2 text-3xl text-parchment">Help &amp; house rules</h1>
      <p className="mt-2 text-sm text-muted">
        Crown &amp; Coin runs on Parlamentum in-game gold only. There is no cash value, no cash out and no connection to
        Parlamentum beyond the player names our members use.
      </p>

      <div className="mt-6 space-y-5">
        <section className="card p-5">
          <h2 className="display text-lg text-parchment">1. Getting a seat</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>Register with your exact Parlamentum username. That name is how your deposit is matched.</li>
            <li>Choose a password unique to this casino — never reuse your Parlamentum password.</li>
            <li>Confirm the 18+ gate. One account per player; multi-accounting forfeits balances.</li>
          </ol>
        </section>

        <section className="card p-5">
          <h2 className="display text-lg text-parchment">2. Deposits</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>
              Send gold in-game to <span className="text-gold-bright">{wallet.operatorName}</span> from the character
              whose name matches your account.
            </li>
            <li>Copy the transfer reference / transaction id from the game.</li>
            <li>
              Open the wallet, enter the amount (min {fmt(wallet.minDeposit)}) and that reference, then submit. Each
              reference can be used once.
            </li>
            <li>The operator matches the transfer and credits your balance. Nothing is credited until confirmed.</li>
          </ol>
          <p className="mt-3 text-xs text-muted">
            Fake or unverifiable references are rejected. Do not send gold with a name other than your registered
            username — it cannot be credited.
          </p>
        </section>

        <section className="card p-5">
          <h2 className="display text-lg text-parchment">3. Withdrawals</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Request an amount (min {fmt(wallet.minWithdrawal)}). The gold is held from your available balance
            immediately so it cannot be spent twice while the operator sends it in-game. Once sent, the operator marks
            the request paid. Rejected requests are refunded to your balance in full. Requests at or above{" "}
            {fmt(wallet.withdrawalReviewThreshold)} gold get manual review, and the daily cap is{" "}
            {fmt(wallet.maxWithdrawalPerDay)} gold.
          </p>
        </section>

        <section className="card p-5">
          <h2 className="display text-lg text-parchment">4. Odds, limits and the board</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Every game page publishes its exact theoretical RTP, payout table and segment weights. RTP is calculated
            from the configured paytable with integer rounding — it is not a promise of short-term results. Betting
            limits, maximum payouts per bet and rolling 24-hour wager caps are shown on each table.
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-muted">
            <li>• Maximum payout caps are applied server-side before any credit.</li>
            <li>• Only one let-it-ride round and one High-Low card can be open at a time.</li>
            <li>• High-Low ties go to the house; the published multiplier already accounts for that.</li>
            <li>• Frozen, banned, cooling-down or self-excluded accounts cannot wager.</li>
            <li>• The operator cannot edit or delete ledger rows; every movement is append-only.</li>
          </ul>
        </section>

        <section id="fairness" className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="display text-lg text-parchment">5. Provably fair</h2>
            <span className="badge badge-teal">server RNG</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Outcomes are decided on the server. Your account holds a secret 32-byte server seed; its SHA-256 hash is
            shown to you before you play. Every bet uses HMAC-SHA256(serverSeed, userId:clientSeed:nonce:block) to
            derive the random floats. Rotating your seed in the wallet reveals the old seed and commits to a new hash —
            so you can check that the committed hash matches the revealed seed and replay any bet.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-line/80 bg-[#050810] p-3 font-mono text-[0.68rem] leading-relaxed text-[#c9c2ae]">
{`# verify a revealed seed against its commitment
sha256(serverSeed) == publishedHash

# replay a nonce
floats = HMAC_SHA256(serverSeed, userId + ":" + clientSeed + ":" + nonce + ":" + block)
float  = first 4 bytes as uint32 / 2^32`}
          </pre>
          <p className="mt-2 text-xs text-muted">
            Changing odds never rewrites history: each bet row stores the configuration snapshot, the seed hash and
            the nonce it used.
          </p>
        </section>

        <section className="card p-5">
          <h2 className="display text-lg text-parchment">6. Safeguards</h2>
          <ul className="mt-3 space-y-1.5 text-sm text-muted">
            <li>• Passwords are hashed with bcrypt; sessions are httpOnly cookies hashed in the database.</li>
            <li>• Every state-changing action is CSRF-protected and rate-limited.</li>
            <li>• Cool-down (1h/24h) blocks betting; self-exclusion (1/7/30 days) blocks betting and deposits.</li>
            <li>• Withdrawals stay open even while excluded so you can always take gold out.</li>
            <li>• The 18+ gate is required before the floor opens.</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/wallet#responsible" className="btn btn-ghost !text-[0.7rem]">
              Set a cool-down or self-exclude
            </Link>
            <Link href="/wallet" className="btn btn-ghost !text-[0.7rem]">
              Open wallet
            </Link>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="display text-lg text-parchment">7. FAQ</h2>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-parchment">My deposit is not credited yet.</dt>
              <dd className="text-muted">
                Deposits are manual. Check that the reference matches the in-game transfer exactly; the operator
                usually reviews within a day.
              </dd>
            </div>
            <div>
              <dt className="text-parchment">Can I have two accounts?</dt>
              <dd className="text-muted">No. One seat per Parlamentum player.</dd>
            </div>
            <div>
              <dt className="text-parchment">Is the house profit my loss?</dt>
              <dd className="text-muted">
                House profit is total wagers minus total payouts across all players. Individual results vary;{" "}
                {pct(100 - 95)} is a long-run average, not a per-session outcome.
              </dd>
            </div>
            <div>
              <dt className="text-parchment">Who do I contact?</dt>
              <dd className="text-muted">
                The operator account is <span className="text-gold-bright">{wallet.operatorName}</span> in-game. Quote
                your reference code and username.
              </dd>
            </div>
          </dl>
        </section>

        <section className="card border-rose/30 p-5">
          <h2 className="display text-lg text-[#e9a1a6]">Not affiliated with Parlamentum</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Crown &amp; Coin is an independent, player-run casino. It is not operated by, endorsed by, or affiliated
            with Parlamentum or its developers. Gold has no cash value and cannot be redeemed for money. Play only if
            you are 18+ and it stays fun.
          </p>
        </section>
      </div>
    </div>
  );
}
