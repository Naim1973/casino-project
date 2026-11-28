import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { translator } from "@/lib/i18n";
import { LoginForm } from "@/components/AuthForms";
import { CrownMark } from "@/components/GameIcon";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getSessionUser();
  if (user) redirect("/");
  const { t } = await translator();
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <div className="card card-gold p-6 sm:p-8">
        <CrownMark className="h-10 w-10" />
        <p className="eyebrow mt-5">Members' entrance</p>
        <h1 className="display mt-2 text-2xl text-parchment">{t("signin_title")}</h1>
        <p className="mt-2 text-sm text-muted">Sign in with the username and password you registered here.</p>
        <div className="rule my-5" />
        <LoginForm next={safeNext} />
      </div>
      <p className="mt-4 text-center text-[0.65rem] uppercase tracking-[0.18em] text-muted/60">
        Operator accounts use this same door
      </p>
    </div>
  );
}
