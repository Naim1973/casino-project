import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { translator } from "@/lib/i18n";
import { logoutAction } from "@/app/actions/auth";
import { fmt } from "@/lib/format";
import { CrownMark } from "./GameIcon";
import { NavLinks } from "./NavLinks";

export async function SiteNav() {
  const user = await getSessionUser();
  const { t } = await translator();

  const items = [
    { href: "/", label: t("nav_home") },
    { href: "/games", label: t("nav_games") },
    { href: "/wallet", label: t("nav_wallet") },
    { href: "/help", label: t("nav_help") },
    ...(user?.role === "admin" ? [{ href: "/admin", label: t("nav_admin") }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-[#070a12]/90 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4">
        <div className="flex h-16 items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <CrownMark className="h-8 w-8" />
            <span className="leading-none">
              <span className="display block text-[0.98rem] text-parchment">Crown &amp; Coin</span>
              <span className="mt-1 block text-[0.55rem] uppercase tracking-[0.32em] text-gold/80">
                Parlamentum gold
              </span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7">
            <NavLinks items={items} />
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <Link
                  href="/wallet"
                  data-balance
                  className="flex items-center gap-2 rounded-lg border border-gold/35 bg-gold/8 px-2.5 py-1.5"
                  title={t("balance")}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-gold-bright shadow-[0_0_8px_rgba(235,198,92,0.9)]" />
                  <span className="num font-display text-[0.85rem] tracking-wide text-gold-bright">
                    {fmt(user.balance)}
                  </span>
                  <span className="hidden sm:inline text-[0.6rem] uppercase tracking-[0.16em] text-gold/70">gold</span>
                </Link>
                <form action={logoutAction} className="hidden sm:block">
                  <button type="submit" className="btn btn-ghost !px-2.5 !py-1.5 !text-[0.66rem]">
                    {t("nav_logout")}
                  </button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login" className="btn btn-ghost !px-2.5 !py-1.5 !text-[0.68rem]">
                  {t("nav_login")}
                </Link>
                <Link href="/register" className="btn btn-primary !px-3 !py-1.5 !text-[0.68rem]">
                  {t("nav_register")}
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="flex md:hidden items-center gap-5 overflow-x-auto pb-2">
          <NavLinks items={items} mobile />
        </div>
      </div>
    </header>
  );
}
