import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { translator } from "@/lib/i18n";
import { RegisterForm } from "@/components/AuthForms";
import { CrownMark } from "@/components/GameIcon";

export default async function RegisterPage() {
  const user = await getSessionUser();
  if (user) redirect("/");
  const { t } = await translator();

  return (
    <div className="mx-auto flex max-w-lg flex-col px-4 py-12">
      <div className="card card-gold p-6 sm:p-8">
        <CrownMark className="h-10 w-10" />
        <p className="eyebrow mt-5">New seat</p>
        <h1 className="display mt-2 text-2xl text-parchment">{t("register_title")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Register with your exact Parlamentum username. Your casino password is separate from the game — never reuse
          your Parlamentum password here.
        </p>
        <div className="rule my-5" />
        <RegisterForm />
      </div>
      <p className="mt-4 text-center text-[0.65rem] uppercase tracking-[0.18em] text-muted/60">
        18+ · In-game gold only · Not affiliated with Parlamentum
      </p>
    </div>
  );
}
