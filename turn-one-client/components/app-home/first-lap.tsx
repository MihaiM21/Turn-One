"use client";

import Link from "next/link";

import { PageHead } from "@/components/shell/page-head";
import { InBar } from "@/components/shell/shell-context";
import { SETUP_STEPS } from "@/components/turn-one-link/setup-content";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { useFocus } from "@/hooks/use-focus";
import { useIsWide } from "@/hooks/use-is-wide";
import { cn } from "@/lib/utils";

import { BetaNotice } from "./beta-notice";
import { FocusNotice } from "./focus-notice";

/** Home before there is anything to show on it: how to get the first lap. */
export function FirstLap() {
  const isWide = useIsWide();
  const { focus } = useFocus();
  return (
    <>
      <InBar>{isWide ? <PageHead /> : <span className="flex-1" />}</InBar>
      <div data-desk className="flex min-h-[calc(100dvh-var(--bar)-54px)] flex-col bg-panel text-body font-medium text-ink stage:min-h-[calc(100dvh-var(--bar))]">
        {focus === null ? <FocusNotice /> : <BetaNotice />}
        <div className="screen m-[var(--desk-gap)] flex-1 px-edge pb-10 pt-5 stage:px-8 stage:pt-9">
          <h1 className="text-2xl font-semibold tracking-[-0.01em] stage:text-3xl">Four steps to your first lap</h1>
          <ol className="mt-5 max-w-[720px]">
            {SETUP_STEPS.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[28px_minmax(0,1fr)] border-t border-panel-line py-3.5 last:border-b">
                <span className="font-figures text-title font-semibold text-ink-dim">{i + 1}</span>
                <div>
                  <h2 className="font-semibold">{step.title}</h2>
                  <p className="mt-0.5 text-pretty leading-snug text-ink-mid">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/simracing/download" className={cn(mainButtonClass, "h-11 px-4 lg:h-10")}>
              Get Turn One Link
            </Link>
            <Link href="/simracing/sessions/sample" className={cn(buttonClass, "h-11 px-4 lg:h-10")}>
              Look at a sample lap first
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
