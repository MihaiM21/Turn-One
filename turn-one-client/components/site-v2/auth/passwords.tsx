"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { requestPasswordReset, resetPassword } from "@/lib/emailService";
import { accountProblem } from "@/lib/join";
import { FORGOT, RESET } from "@/lib/site/auth";

import { Field, PasswordField } from "../fields";
import { GoButton, GoLink } from "../ui";
import { FormNote, quietLink } from "./auth-scene";

export function ForgotForm() {
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    setState("busy");
    setProblem(null);
    try {
      await requestPasswordReset(email);
      setState("sent");
    } catch (error) {
      setProblem(accountProblem(error, FORGOT.problem));
      setState("ready");
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <GoButton type="submit" disabled={state === "busy"} className="mt-1 disabled:opacity-60">
        {state === "busy" ? "Sending…" : "Send the link"}
      </GoButton>
      <FormNote problem={problem} note={state === "sent" ? FORGOT.sent : null} />
      <p className="text-base">
        <Link href="/auth/login" className={quietLink}>
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, setState] = useState<"ready" | "busy" | "done">("ready");
  const [problem, setProblem] = useState<string | null>(token ? null : RESET.missing);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password"));
    setState("busy");
    setProblem(null);
    try {
      await resetPassword(token, password, password);
      setState("done");
    } catch (error) {
      const text = accountProblem(error, RESET.problem);
      setProblem(/invalid or expired/i.test(text) ? RESET.problem : text);
      setState("ready");
    }
  }

  if (state === "done") {
    return (
      <div className="grid justify-items-start gap-5">
        <p role="status">{RESET.done}</p>
        <GoLink href="/auth/login">Sign in</GoLink>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <PasswordField label="New password" name="password" autoComplete="new-password" required minLength={8} placeholder="At least 8 characters" disabled={!token} />
      <GoButton type="submit" disabled={!token || state === "busy"} className="mt-1 disabled:opacity-60">
        {state === "busy" ? "Changing it…" : "Change it"}
      </GoButton>
      <FormNote problem={problem} />
      {problem ? (
        <p className="text-base">
          <Link href="/auth/forgot-password" className={quietLink}>
            Ask for a new link
          </Link>
        </p>
      ) : null}
    </form>
  );
}
