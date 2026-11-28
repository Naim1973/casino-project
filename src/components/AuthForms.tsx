"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, registerAction } from "@/app/actions/auth";
import { SubmitButton } from "./SubmitButton";
import { EMPTY_STATE } from "@/lib/forms";

export function LoginForm({ next, hint }: { next: string; hint?: string }) {
  const [state, action] = useActionState(loginAction, EMPTY_STATE);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label className="label" htmlFor="login-username">
          Parlamentum username
        </label>
        <input
          id="login-username"
          name="username"
          autoComplete="username"
          className="input"
          placeholder="Exact in-game name"
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="login-password">
          Password
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          className="input"
          required
        />
      </div>
      {state.error && <p className="rounded-md border border-rose/40 bg-rose/10 px-3 py-2 text-xs text-[#e9a1a6]">{state.error}</p>}
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <SubmitButton className="btn btn-primary w-full !py-3">Sign in</SubmitButton>
      <p className="text-center text-xs text-muted">
        No seat yet?{" "}
        <Link href="/register" className="link">
          Register
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, EMPTY_STATE);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="reg-username">
          Parlamentum username
        </label>
        <input
          id="reg-username"
          name="username"
          autoComplete="username"
          className="input"
          placeholder="Exactly as in-game"
          required
          minLength={3}
          maxLength={24}
        />
        <p className="mt-1 text-[0.68rem] text-muted">Use the exact spelling — that is how deposits are matched.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="reg-password">
            Password
          </label>
          <input
            id="reg-password"
            name="password"
            type="password"
            autoComplete="new-password"
            className="input"
            required
            minLength={8}
          />
        </div>
        <div>
          <label className="label" htmlFor="reg-confirm">
            Confirm
          </label>
          <input
            id="reg-confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            className="input"
            required
            minLength={8}
          />
        </div>
      </div>
      <label className="flex items-start gap-2 rounded-md border border-line bg-[#080c15] px-3 py-2.5 text-xs text-muted">
        <input type="checkbox" name="adult" className="mt-0.5 accent-[#D4A02A]" />
        <span>I am 18 or older and accept the house rules. I understand gold has no cash value.</span>
      </label>
      {state.error && <p className="rounded-md border border-rose/40 bg-rose/10 px-3 py-2 text-xs text-[#e9a1a6]">{state.error}</p>}
      <SubmitButton className="btn btn-primary w-full !py-3">Take a seat</SubmitButton>
      <p className="text-center text-xs text-muted">
        Already registered?{" "}
        <Link href="/login" className="link">
          Sign in
        </Link>
      </p>
    </form>
  );
}
