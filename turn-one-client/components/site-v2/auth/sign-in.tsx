"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { useAuthIntent } from "@/hooks/use-auth-intent";
import { intentQuery } from "@/lib/auth-utils";
import { accountProblem, afterSignIn } from "@/lib/join";
import { SIGN_IN } from "@/lib/site/auth";

import { Field, PasswordField } from "../fields";
import { GoButton } from "../ui";
import { FormNote, quietLink } from "./auth-scene";

export function SignInForm() {
  const router = useRouter();
  const intent = useAuthIntent();
  const { login, isAuthenticated, loading } = useAuth();
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isLeaving = useRef(false);

  const leave = async () => {
    if (isLeaving.current) return;
    isLeaving.current = true;
    router.replace(await afterSignIn(window.location.search));
  };

  // Somebody who is signed in already has nothing to do here.
  useEffect(() => {
    if (!loading && isAuthenticated) void leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `leave` only reads the address and runs once
  }, [loading, isAuthenticated]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    try {
      const response = await login(String(form.get("email")), String(form.get("password")));
      if (!response.success) throw new Error(response.message);
      await leave();
    } catch (error) {
      setProblem(accountProblem(error, SIGN_IN.problem));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
        required
        aside={
          <Link href="/auth/forgot-password" className="inline-flex min-h-6 items-center text-body font-medium text-bone-dim underline underline-offset-4 hover:text-white">
            Lost it?
          </Link>
        }
      />
      <GoButton type="submit" disabled={isBusy} className="mt-1 disabled:opacity-60">
        {isBusy ? "Signing in…" : "Sign in"}
      </GoButton>
      <FormNote problem={problem} />
      <p className="text-base text-bone-mid">
        New here?{" "}
        <Link href={`/auth/signup${intentQuery(intent ?? "beta")}`} className={quietLink}>
          Join the beta
        </Link>
      </p>
    </form>
  );
}
