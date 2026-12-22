"use client";

import { ANATOMY } from "@/lib/rig/anatomy";
import { pickPart, rigMode, stepTour, tourPart, tourPlaying } from "@/lib/rig/controls";
import { cn } from "@/lib/utils";

import styles from "./rig.module.css";
import { useStore } from "./use-store";

const button = "grid h-10 w-11 place-items-center border border-bone/35 text-bone transition-colors hover:bg-bone/15 stage:h-[30px] stage:w-[34px]";
const icon = "size-[15px] fill-none stroke-current stroke-2";

/** The exploded car's labels and its caption: one part is lit and explained at a time. */
export function AnatomyTour() {
  const index = useStore(tourPart);
  const playing = useStore(tourPlaying);
  const mode = useStore(rigMode);
  const part = ANATOMY[index];

  const step = (by: number) => {
    tourPlaying.set(false);
    stepTour(by);
  };

  return (
    <div className="grid min-h-[168px] grid-cols-[1fr_auto] content-start gap-x-5 border-t border-bone/20 pt-3.5 stage:min-h-[148px]">
      <p className="font-display text-[26px] leading-none tracking-normal text-bone stage:text-3xl">{part.name}</p>
      <div className="flex items-center gap-1.5 text-[15px] text-[#a59f94]">
        <span className="mr-1.5 tabular-nums">
          {index + 1} of {ANATOMY.length}
        </span>
        <button type="button" className={button} onClick={() => step(-1)} aria-label="Previous part">
          <svg viewBox="0 0 16 16" className={cn(icon, "rotate-180")} aria-hidden="true">
            <path d="M1 8h13M9 3l5 5-5 5" />
          </svg>
        </button>
        {/* A picture doesn't move on by itself, so there is nothing to stop. */}
        {mode === "still" ? null : (
          <button
            type="button"
            className={button}
            onClick={() => tourPlaying.set(!playing)}
            aria-label={playing ? "Stop moving through the parts" : "Move through the parts"}
          >
            <svg viewBox="0 0 16 16" className={icon} aria-hidden="true">
              <path d={playing ? "M5 3v10M11 3v10" : "M4 2.5v11l9-5.5z"} />
            </svg>
          </button>
        )}
        <button type="button" className={button} onClick={() => step(1)} aria-label="Next part">
          <svg viewBox="0 0 16 16" className={icon} aria-hidden="true">
            <path d="M1 8h13M9 3l5 5-5 5" />
          </svg>
        </button>
      </div>
      {/* Read out only when the visitor picks a part, not every few seconds. */}
      <div aria-live={playing && mode !== "still" ? "off" : "polite"} className="col-span-full">
        <p className="mt-2 text-[16.5px] leading-snug text-[#d2d2d2] stage:text-lg">{part.text}</p>
        {part.recorded ? <p className="mt-2 text-base leading-snug text-[#a59f94]">Link records {part.recorded}.</p> : null}
      </div>

      {ANATOMY.map((a, i) => (
        <button
          key={a.name}
          type="button"
          data-tour=""
          data-part={a.anchor}
          data-offset={a.label.join()}
          aria-pressed={i === index}
          onClick={() => pickPart(i)}
          onFocus={() => pickPart(i)}
          onPointerEnter={(e) => e.pointerType === "mouse" && pickPart(i)}
          className={cn(
            styles.label,
            "font-display whitespace-nowrap border px-1.5 pb-1 pt-[3px] text-[13px] leading-none tracking-[0.07em] transition-[background-color,color] stage:px-[9px] stage:pb-[5px] stage:pt-1 stage:text-base",
            i === index ? "border-bone bg-bone text-background shadow-[0_0_22px_#ede8de59]" : "border-bone/35 bg-background/90 text-[#c9c2b6]",
          )}
        >
          {a.name}
        </button>
      ))}
    </div>
  );
}
