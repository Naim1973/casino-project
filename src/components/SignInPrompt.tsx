import Link from "next/link";
import { CrownMark } from "./GameIcon";

export function SignInPrompt({ title, body }: { title: string; body: string }) {
  return (
    <div className="card card-gold p-7">
      <CrownMark className="h-10 w-10" />
      <p className="eyebrow mt-5">Seat required</p>
      <h2 className="display mt-2 text-2xl text-parchment">{title}</h2>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">{body}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/register" className="btn btn-primary">
          Register
        </Link>
        <Link href="/login" className="btn btn-ghost">
          Sign in
        </Link>
      </div>
    </div>
  );
}
