"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Dashboard", exact: true },
  { href: "/admin/deposits", label: "Deposits" },
  { href: "/admin/withdrawals", label: "Withdrawals" },
  { href: "/admin/players", label: "Players" },
  { href: "/admin/ledger", label: "Ledger" },
  { href: "/admin/odds", label: "Odds" },
  { href: "/admin/settings", label: "Limits" },
];

export function AdminNav({ deposits, withdrawals }: { deposits: number; withdrawals: number }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto rounded-lg border border-line/80 bg-[#080c15] p-1">
      {LINKS.map((link) => {
        const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
        const count = link.href === "/admin/deposits" ? deposits : link.href === "/admin/withdrawals" ? withdrawals : 0;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 font-display text-[0.7rem] uppercase tracking-[0.14em] transition-colors ${
              active ? "bg-gold/12 text-gold-bright" : "text-muted hover:text-parchment"
            }`}
          >
            {link.label}
            {count > 0 && (
              <span className="rounded-full bg-rose/20 px-1.5 text-[0.6rem] text-[#e9a1a6]">{count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
