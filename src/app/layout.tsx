import type { Metadata } from "next";
import "./globals.css";
import { cookies } from "next/headers";
import { SiteNav } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { AgeGate } from "@/components/AgeGate";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Crown & Coin — Parlamentum Gold Casino",
  description:
    "A player-run casino for Parlamentum in-game gold. Five-reel slots, fortune wheel and let-it-ride with published odds and provably fair outcomes.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const aged = store.get("cc_age")?.value === "1";
  const lang = store.get("cc_lang")?.value === "es" ? "es" : "en";

  return (
    <html lang={lang}>
      <head>
        <link rel="preload" href="/fonts/inter-var.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link
          rel="preload"
          href="/fonts/barlow-condensed-600.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        {!aged && <AgeGate />}
        <SiteNav />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
