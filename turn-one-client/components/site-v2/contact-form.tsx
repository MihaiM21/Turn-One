"use client";

import { useState, type FormEvent } from "react";

import { Field, LongField } from "./fields";
import { GoButton } from "./ui";

type State = "ready" | "sending" | "sent" | { problem: string };

const BACKEND = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5271/api").replace(/\/api$/, "");

/** The lengths are the server's (`ContactFormDto`). */
export function ContactForm() {
  const [state, setState] = useState<State>("ready");

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setState("sending");
    try {
      const response = await fetch(`${BACKEND}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const result = (await response.json().catch(() => null)) as { success?: boolean; message?: string } | null;
      if (!response.ok || !result?.success) {
        setState({ problem: result?.message || "The message wasn’t sent. Check the fields and try again." });
        return;
      }
      form.reset();
      setState("sent");
    } catch {
      setState({ problem: "We couldn’t reach our server, so the message wasn’t sent. Try again in a few minutes, or write to the address above." });
    }
  }

  return (
    <form onSubmit={send} className="grid max-w-[640px] gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" name="firstName" autoComplete="given-name" required maxLength={100} />
        <Field label="Last name" name="lastName" autoComplete="family-name" required maxLength={100} />
      </div>
      <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={255} />
      <Field label="Team, league or company (optional)" name="company" autoComplete="organization" maxLength={200} />
      <Field label="What is it about?" name="subject" required maxLength={200} />
      <LongField label="Message" name="message" required rows={7} maxLength={2000} />
      <GoButton type="submit" disabled={state === "sending"} className="mt-1 justify-self-start disabled:opacity-60">
        {state === "sending" ? "Sending…" : "Send"}
      </GoButton>
      <p role="status" className="min-h-6 text-base">
        {state === "sent" ? "Sent. We’ll answer by email." : null}
        {typeof state === "object" ? <span className="text-lost">{state.problem}</span> : null}
      </p>
    </form>
  );
}
