"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Turnstile, turnstileEnabled } from "@/components/auth/turnstile";
import { register } from "@/lib/auth";
import { intentQuery, rememberAuthIntent, setAuthToken } from "@/lib/auth-utils";
import { accountProblem, afterSignIn, forgetBetaAnswers, keepBetaAnswers } from "@/lib/join";
import { BETA_INPUTS, BETA_PLATFORMS, type BetaInput, type BetaPlatform, type BetaSim } from "@/lib/simracing/api";
import { SIMS } from "@/lib/simracing/sims";
import { JOIN_PAGE } from "@/lib/site/auth";

import { Field, PasswordField, PickMany, PickOne } from "../fields";
import { GoButton, Lead } from "../ui";
import { FormNote, quietLink } from "./auth-scene";

const SIM_OPTIONS = SIMS.map((s) => ({ value: s.id as BetaSim, label: s.label.replace(" · ", ", ") }));

/** What you drive, then your account. The first is the beta application; it is sent when you first sign in. */
export function JoinForm() {
  const [step, setStep] = useState<"drive" | "account">("drive");
  const [sims, setSims] = useState<BetaSim[]>([]);
  const [platform, setPlatform] = useState<BetaPlatform>("pc");
  const [input, setInput] = useState<BetaInput>("wheel");
  const [problem, setProblem] = useState<string | null>(null);

  function toAccount(applies: boolean) {
    if (applies && !sims.length) return setProblem(JOIN_PAGE.pickOne);
    if (applies) {
      keepBetaAnswers({ sims, platform, input });
      rememberAuthIntent("beta");
    } else {
      forgetBetaAnswers();
      setSims([]);
    }
    setProblem(null);
    setStep("account");
  }

  if (step === "account") return <AccountForm applies={sims.length > 0} onBack={() => setStep("drive")} />;

  return (
    <>
      <Lead className="-mt-2 mb-5">{JOIN_PAGE.drive}</Lead>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          toAccount(true);
        }}
      >
        <PickMany
          legend="What do you drive?"
          options={SIM_OPTIONS}
          picked={sims}
          onChange={(picked) => {
            setSims(picked);
            setProblem(null);
          }}
        />
        <div className="flex flex-wrap gap-x-7 gap-y-5">
          <PickOne legend="On" options={BETA_PLATFORMS} picked={platform} onChange={setPlatform} />
          <PickOne legend="With" options={BETA_INPUTS} picked={input} onChange={setInput} />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <GoButton type="submit">Continue</GoButton>
          <button type="button" onClick={() => toAccount(false)} className="min-h-11 text-base font-semibold text-[#a59f94] underline underline-offset-4 hover:text-white">
            Skip this
          </button>
        </div>
        <FormNote problem={problem} />
      </form>
      <p className="text-base text-[#cfcfcf]">
        Have an account?{" "}
        <Link href={`/auth/login${intentQuery("beta")}`} className={quietLink}>
          Sign in
        </Link>
      </p>
    </>
  );
}

function AccountForm({ applies, onBack }: { applies: boolean; onBack: () => void }) {
  const router = useRouter();
  const { refresh } = useAuth();
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const waitsForCheck = turnstileEnabled() && !turnstileToken;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    setBusy(true);
    setProblem(null);
    try {
      const response = await register({
        username: String(form.get("username")).trim(),
        email: String(form.get("email")),
        password,
        // The server asks for it twice; the form lets you read what you typed instead.
        confirmPassword: password,
        turnstileToken: turnstileToken ?? undefined,
      });
      if (!response.success) throw new Error(response.message);
      if (!response.emailConfirmed) return router.push("/auth/check-email");
      // Only a confirmed account gets a session.
      setAuthToken(response.token);
      await refresh();
      router.push(await afterSignIn(""));
    } catch (error) {
      setProblem(accountProblem(error, JOIN_PAGE.problem));
      setBusy(false);
      // A security check counts for one try. The next one needs a new check.
      setTurnstileToken(null);
      setTries((n) => n + 1);
    }
  }

  return (
    <>
      <Lead className="-mt-2 mb-5">{applies ? JOIN_PAGE.account : JOIN_PAGE.accountOnly}</Lead>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Driver name" name="username" autoComplete="username" autoFocus required minLength={3} maxLength={50} />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <PasswordField label="Password" name="password" autoComplete="new-password" required minLength={8} placeholder="At least 8 characters" />
        {turnstileEnabled() ? <Turnstile key={tries} onToken={setTurnstileToken} className="min-h-[65px]" /> : null}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <GoButton type="submit" disabled={isBusy || waitsForCheck} className="disabled:opacity-60">
            {isBusy ? "Making it…" : "Make my account"}
          </GoButton>
          <button type="button" onClick={onBack} className="min-h-11 text-base font-semibold text-[#a59f94] underline underline-offset-4 hover:text-white">
            Back
          </button>
        </div>
        <FormNote problem={problem} />
      </form>
      <p className="text-[15px] text-[#a59f94]">
        With an account you agree to the{" "}
        <Link href="/terms" className={quietLink}>
          Terms
        </Link>{" "}
        and the{" "}
        <Link href="/privacy" className={quietLink}>
          Privacy Policy
        </Link>
        .
      </p>
    </>
  );
}
