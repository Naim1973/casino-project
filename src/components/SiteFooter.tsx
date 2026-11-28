import Link from "next/link";
import { translator, LANGUAGES } from "@/lib/i18n";
import { setLanguageAction } from "@/app/actions/auth";
import { CrownMark } from "./GameIcon";

export async function SiteFooter() {
  const { lang, t } = await translator();
  return (
    <footer className="mt-16 border-t border-line/70 bg-[#06080f]">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="flex flex-col gap-8 md:flex-row md:justify-between">
          <div className="max-w-md">
            <div className="flex items-center gap-2">
              <CrownMark className="h-7 w-7" />
              <span className="display text-sm text-parchment">Crown &amp; Coin</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">{t("disclaimer")}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {t("welcome_18")} Play responsibly — set a cool-down or self-exclude from your wallet at any time.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 text-xs">
            <div>
              <p className="eyebrow mb-2">{t("nav_games")}</p>
              <ul className="space-y-1.5 text-muted">
                <li>
                  <Link href="/" className="hover:text-parchment">
                    {t("feature_slot")}
                  </Link>
                </li>
                <li>
                  <Link href="/games/wheel" className="hover:text-parchment">
                    {t("feature_wheel")}
                  </Link>
                </li>
                <li>
                  <Link href="/games/coinflip" className="hover:text-parchment">
                    {t("feature_coin")}
                  </Link>
                </li>
                <li>
                  <Link href="/games/highlow" className="hover:text-parchment">
                    High-Low
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="eyebrow mb-2">{t("nav_help")}</p>
              <ul className="space-y-1.5 text-muted">
                <li>
                  <Link href="/help" className="hover:text-parchment">
                    Rules &amp; deposits
                  </Link>
                </li>
                <li>
                  <Link href="/help#fairness" className="hover:text-parchment">
                    {t("provably_fair")}
                  </Link>
                </li>
                <li>
                  <Link href="/wallet#responsible" className="hover:text-parchment">
                    Responsible play
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 border-t border-line/60 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[0.65rem] uppercase tracking-[0.2em] text-muted/70">
            © {new Date().getFullYear()} Crown &amp; Coin · In-game gold only · No cash value
          </p>
          <form action={setLanguageAction} className="flex items-center gap-1">
            <span className="mr-1 text-[0.6rem] uppercase tracking-[0.18em] text-muted/70">{t("language")}</span>
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                name="lang"
                value={l.code}
                type="submit"
                className={`rounded border px-2 py-0.5 font-display text-[0.65rem] tracking-[0.14em] ${
                  lang === l.code
                    ? "border-gold/60 bg-gold/10 text-gold-bright"
                    : "border-line text-muted hover:text-parchment"
                }`}
              >
                {l.label}
              </button>
            ))}
          </form>
        </div>
      </div>
    </footer>
  );
}
