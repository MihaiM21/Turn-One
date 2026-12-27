"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Turnstile, turnstileEnabled } from "@/components/auth/turnstile";
import { register } from "@/lib/auth";
import { FOCUSES, type FocusId } from "@/lib/focus";
import { intentQuery, rememberAuthIntent, setAuthToken } from "@/lib/auth-utils";
import { accountProblem, afterSignIn, forgetBetaAnswers, keepBetaAnswers } from "@/lib/join";
import { BETA_INPUTS, BETA_PLATFORMS, type BetaInput, type BetaPlatform, type BetaSim } from "@/lib/simracing/api";
import { SIMS } from "@/lib/simracing/sims";
import { JOIN_PAGE } from "@/lib/site/auth";

import { Field, PasswordField, PickMany, PickOne } from "../fields";
import { GoButton, Lead } from "../ui";
import { FormNote, quietLink } from "./auth-scene";

const SIM_OPTIONS = SIMS.map((s) => ({ value: s.id as BetaSim, label: s.label.replace(" · ", ", ") }));

/** What you come for, what you drive, then your account. What you drive is the beta application; it is sent when you first sign in. */
export function JoinForm() {
  const [step, setStep] = useState<"focus" | "drive" | "account">("focus");
  const [focus, setFocus] = useState<FocusId>("sim");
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

  function toFocus(picked: FocusId) {
    setFocus(picked);
    if (picked !== "f1") return setStep("drive");
    // The beta is for drivers.
    forgetBetaAnswers();
    setSims([]);
    setStep("account");
  }

  if (step === "focus") {
    return (
      <>
        <Lead className="-mt-2 mb-5">{JOIN_PAGE.focus}</Lead>
        <ul className="grid gap-2.5">
          {FOCUSES.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => toFocus(f.id)}
                className="press group/focus flex w-full items-center gap-4 rounded-md bg-panel/90 px-4 py-3.5 text-left ring-1 ring-inset ring-white/10 hover:bg-panel-raised hover:ring-bone/40"
              >
                <span className="min-w-0 flex-1">
                  <span className="font-display block text-2xl leading-none tracking-normal text-bone">{f.name}</span>
                  <span className="mt-1.5 block text-pretty text-base leading-snug text-bone-mid">{f.text}</span>
                </span>
                <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 flex-none fill-none stroke-bone-dim stroke-2 transition-transform group-hover/focus:translate-x-1 group-hover/focus:stroke-bone motion-reduce:transition-none">
                  <path d="M6 2l6 6-6 6" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-base text-bone-mid">
          Have an account?{" "}
          <Link href={`/auth/login${intentQuery("beta")}`} className={quietLink}>
            Sign in
          </Link>
        </p>
      </>
    );
  }
  if (step === "account") return <AccountForm focus={focus} applies={sims.length > 0} onBack={() => setStep(focus === "f1" ? "focus" : "drive")} />;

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
          <button type="button" onClick={() => toAccount(false)} className="min-h-11 text-base font-semibold text-bone-dim underline underline-offset-4 hover:text-white">
            Skip this
          </button>
          <button type="button" onClick={() => setStep("focus")} className="min-h-11 text-base font-semibold text-bone-dim underline underline-offset-4 hover:text-white">
            Back
          </button>
        </div>
        <FormNote problem={problem} />
      </form>
    </>
  );
}

function AccountForm({ focus, applies, onBack }: { focus: FocusId; applies: boolean; onBack: () => void }) {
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
        focus,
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
      <Lead className="-mt-2 mb-5">{focus === "f1" ? JOIN_PAGE.accountF1 : applies ? JOIN_PAGE.account : JOIN_PAGE.accountOnly}</Lead>
      <form onSubmit={submit} className="grid gap-4">
        <Field label={focus === "f1" ? "Username" : "Driver name"} name="username" autoComplete="username" autoFocus required minLength={3} maxLength={50} />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <PasswordField label="Password" name="password" autoComplete="new-password" required minLength={8} placeholder="At least 8 characters" />
        {turnstileEnabled() ? <Turnstile key={tries} onToken={setTurnstileToken} className="min-h-[65px]" /> : null}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <GoButton type="submit" disabled={isBusy || waitsForCheck} className="disabled:opacity-60">
            {isBusy ? "Making it…" : "Make my account"}
          </GoButton>
          <button type="button" onClick={onBack} className="min-h-11 text-base font-semibold text-bone-dim underline underline-offset-4 hover:text-white">
            Back
          </button>
        </div>
        <FormNote problem={problem} />
      </form>
      <p className="text-body text-bone-dim">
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
