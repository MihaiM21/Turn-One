"use client";

import Link from "next/link";

import { useBetaStatus } from "@/hooks/use-beta-status";

/** The closed beta, until you are in it. */
export function BetaNotice() {
  const status = useBetaStatus();
  if (status !== "none" && status !== "pending") return null;
  return (
    <p className="m-[var(--desk-pad)] mb-[calc(var(--desk-gap)-var(--desk-pad))] rounded-[var(--screen-radius)] shadow-[var(--screen-edge)] flex flex-wrap items-center gap-x-3 gap-y-1 bg-background px-edge py-2.5 text-ink-mid">
      <span>
        {status === "pending" ? (
          <>
            <strong className="font-semibold text-ink">We have your beta application.</strong> The answer shows up here.
          </>
        ) : (
          <>
            <strong className="font-semibold text-ink">The closed beta is open for applications.</strong> Tell us what you drive.
          </>
        )}
      </span>
      <Link href="/simracing/beta" className="font-semibold text-ink underline underline-offset-2 hover:text-white">
        {status === "pending" ? "Change your answers" : "Apply"}
      </Link>
    </p>
  );
}
