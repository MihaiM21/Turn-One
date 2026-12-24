"use client";

import { useRef, useState } from "react";

import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { formatSigned } from "@/lib/lap/format";
import { cn } from "@/lib/utils";
import { LIVE_PANELS } from "@/lib/workbench/levels";

import { useEveryMoment, useLive, useLiveStore } from "./use-live";

const FULL_KEY = "t1.live.fullColour";
/** The bar's ends, seconds. */
const EDGE_S = 1;
/** A colour stays at least this long: flicker says nothing, milliseconds. */
const HOLD_MS = 500;

/** From the middle to where the gap is. */
const barAt = (gapS: number | null) => {
  const share = Math.max(-1, Math.min(1, (gapS ?? 0) / EDGE_S)) * 50;
  return { left: `${share < 0 ? 50 + share : 50}%`, width: `${Math.abs(share)}%` };
};

const wantsFull = () => {
  try {
    return localStorage.getItem(FULL_KEY) === "1";
  } catch {
    return false;
  }
};

/** How far behind your best lap you are right now, big enough to read while you drive. */
export function GapPanel({ against, note, title = LIVE_PANELS.gap }: { /** "your best, 2:05.612" */ against: string | null; note: string | null; title?: string }) {
  const store = useLiveStore();
  const [isFull, setFull] = useState(wantsFull);
  const [trend, setTrend] = useState<-1 | 0 | 1>(0);
  const since = useRef(0);
  const text = useLive((l) => (l.gapS === null ? null : formatSigned(l.gapS)));
  const bar = useRef<HTMLSpanElement>(null);

  useEveryMoment(() => {
    const { gapS, trend: now } = store.get();
    if (bar.current) Object.assign(bar.current.style, barAt(gapS));
    if (now !== trend && performance.now() - since.current > HOLD_MS) {
      since.current = performance.now();
      setTrend(now);
    }
  });

  const isColoured = isFull && text !== null && trend !== 0;
  return (
    <Panel
      title={title}
      drawing
      className="flex-1"
      tools={
        <>
          {against ? <span className="truncate pr-1 text-[13px] text-ink-dim">
              <span className="max-stage:sr-only">Against </span>
              {against}
            </span> : null}
          <button
            type="button"
            aria-pressed={isFull}
            title="Fill the panel with red or green, to read it out of the corner of your eye"
            className={toolClass}
            onClick={() => {
              setFull(!isFull);
              try {
                localStorage.setItem(FULL_KEY, isFull ? "0" : "1");
              } catch {
                // It lasts until the page is closed.
              }
            }}
          >
            Full colour
          </button>
        </>
      }
    >
      {note ? (
        <PanelNote>{note}</PanelNote>
      ) : (
        <div className={cn("flex h-full flex-col justify-center px-[5%] pb-2 transition-colors duration-200 [container-type:size]", isColoured && (trend > 0 ? "bg-crimson" : "bg-[#00a82a]"))}>
          <p role="timer" aria-label="Gap in seconds" className="text-center font-figures text-[clamp(30px,46cqh,150px)] font-semibold leading-none">
            {text ?? <span className="text-ink-dim">–</span>}
          </p>
          <div aria-hidden="true" className={cn("relative mt-[6cqh] h-[clamp(8px,17cqh,48px)]", isColoured ? "bg-black/25" : "bg-[#1c1c1c]")}>
            <span ref={bar} style={barAt(store.get().gapS)} className={cn("absolute inset-y-0", isColoured ? "bg-ink" : trend > 0 ? "bg-crimson" : trend < 0 ? "bg-[#00a82a]" : "bg-[#8a8a8a]")} />
            <span className="absolute -inset-y-[5px] left-1/2 -ml-px w-0.5 bg-ink" />
          </div>
          <p aria-hidden="true" className={cn("mt-1.5 flex justify-between font-figures text-[13px] [@container(max-height:120px)]:hidden", isColoured ? "text-white" : "text-ink-dim")}>
            <span>1 s quicker</span>
            <span>1 s slower</span>
          </p>
        </div>
      )}
    </Panel>
  );
}
