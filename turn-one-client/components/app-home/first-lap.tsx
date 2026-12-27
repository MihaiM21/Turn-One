"use client";

import Link from "next/link";

import { PageHead } from "@/components/shell/page-head";
import { InBar } from "@/components/shell/shell-context";
import { SETUP_STEPS } from "@/components/turn-one-link/setup-content";
import { useIsWide } from "@/hooks/use-is-wide";

import { BetaNotice } from "./beta-notice";

const button = "flex h-11 items-center rounded-key px-4 text-[15px] font-semibold transition-colors";

/** Home before there is anything to show on it: how to get the first lap. */
export function FirstLap() {
  const isWide = useIsWide();
  return (
    <>
      <InBar>{isWide ? <PageHead /> : <span className="flex-1" />}</InBar>
      <div data-desk className="flex min-h-[calc(100dvh-var(--bar)-54px)] flex-col bg-panel text-[15px] font-medium text-ink stage:min-h-[calc(100dvh-var(--bar))]">
        <BetaNotice />
        <div className="flex-1 bg-background px-edge pb-10 pt-5 stage:px-8 stage:pt-9">
          <h1 className="text-2xl font-semibold tracking-[-0.01em] stage:text-[28px]">Four steps to your first lap</h1>
          <ol className="mt-5 max-w-[720px]">
            {SETUP_STEPS.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[28px_minmax(0,1fr)] border-t border-panel-line py-3.5 last:border-b">
                <span className="font-figures text-[17px] font-semibold text-ink-dim">{i + 1}</span>
                <div>
                  <h2 className="font-semibold">{step.title}</h2>
                  <p className="mt-0.5 text-pretty leading-snug text-ink-mid">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/simracing/download" className={`${button} bg-crimson text-white hover:bg-[#ee1733]`}>
              Get Turn One Link
            </Link>
            <Link href="/simracing/sessions/sample" className={`${button} bg-panel-raised hover:bg-panel-active`}>
              Look at a sample lap first
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
