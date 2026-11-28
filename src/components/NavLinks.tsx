"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string };

export function NavLinks({ items, mobile = false }: { items: Item[]; mobile?: boolean }) {
  const pathname = usePathname();
  return (
    <>
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`font-display uppercase tracking-[0.2em] text-[0.72rem] transition-colors ${
              mobile ? "py-2 whitespace-nowrap" : "py-4"
            } ${active ? "text-gold-bright" : "text-muted hover:text-parchment"}`}
          >
            <span className={active ? "border-b border-gold pb-1" : ""}>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}
