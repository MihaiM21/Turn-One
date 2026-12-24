import type { ReactNode } from "react";

import { Tag } from "@/components/site-v2/ui";
import { LAP, START_S } from "@/lib/lap/sample";
import { startMotion } from "@/lib/rig/motion";
import type { TowerRow } from "@/lib/rig/cloud";
import { POSTERS } from "@/lib/rig/posters.gen";
import type { SceneName } from "@/lib/rig/timeline";
import { isViewName, labelsOf, WIDE } from "@/lib/rig/views";
import { cn } from "@/lib/utils";

import styles from "./rig.module.css";

interface SceneProps {
  /** What the instrument draws while this section is on screen. */
  show: SceneName;
  /** Where the text goes; the drawing takes the rest. On a phone text is always at the bottom. */
  align?: "left" | "right" | "centre" | "bottom";
  /** The top of a page: its picture is loaded at once and holds the place until the drawing starts. */
  first?: boolean;
  /** What the board says, for `price` and `year`. */
  text?: string;
  /** The lines of a `tower`. */
  rows?: TowerRow[];
  /** False when the picture made in advance would say something else than the drawing. */
  hasPicture?: boolean;
  id?: string;
  /** Outside the text column: readouts, labels on the lap, a note in the corner. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A full-screen section of a public page with the 3D instrument behind its text. */
export function Scene({ show, align = "left", first = false, text, rows, hasPicture = true, id, aside, className, children }: SceneProps) {
  const poster = POSTERS[show];
  return (
    <section
      id={id}
      data-scene={show}
      data-text={text}
      data-rows={rows && JSON.stringify(rows)}
      className={cn(
        "pointer-events-none relative isolate flex min-h-svh flex-col justify-end gutter pb-11 pt-[70px] *:pointer-events-auto",
        "stage:pb-[90px] stage:pt-[110px]",
        align === "centre" ? "items-center text-center stage:pb-[9vh] [&_p]:mx-auto" : align === "bottom" ? "stage:pb-10" : "stage:justify-center",
        className,
      )}
    >
      {/* Keeps the text readable over the drawing. */}
      <div
        aria-hidden="true"
        className={cn(
          "!pointer-events-none absolute inset-0 -z-1 bg-linear-to-b from-transparent from-46% to-background/85 to-66%",
          align === "left" ? "stage:bg-linear-to-r stage:from-background/95 stage:from-24% stage:via-background/65 stage:via-40% stage:to-transparent stage:to-58%" : "stage:hidden",
        )}
      />
      {hasPicture ? (
        <picture className={cn(styles.poster, "!pointer-events-none")}>
          <source media={`not all and ${WIDE}`} srcSet={poster.tall} />
          {/* A drawing in its exact pixels: the image optimiser would only blur it. */}
          <img src={poster.wide} alt="" loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} decoding="async" />
        </picture>
      ) : null}
      <div
        data-scene-text=""
        className={cn(
          "w-full",
          align === "left" && "stage:w-[min(520px,43vw)]",
          align === "right" && "stage:ml-auto stage:w-[min(520px,43vw)]",
          align === "centre" && "stage:w-[min(100%,900px)]",
        )}
      >
        {children}
      </div>
      {isViewName(show)
        ? labelsOf(show).map((label) => (
            <span key={label.part} aria-hidden="true" data-part={label.part} data-offset={label.offset.join()} className={cn(styles.label, "!pointer-events-none")}>
              <Tag className="block max-stage:text-[13px]">{label.text}</Tag>
            </span>
          ))
        : null}
      {aside}
    </section>
  );
}

/** Speed-wall sections inside one flight share the camera: it goes from the whole lap down to T8. */
export function Flight({ children }: { children: ReactNode }) {
  return <div data-flight="">{children}</div>;
}

/** Text standing by a point of the lap in a `lap` scene. `offset` is in pixels from that point. */
export function LapLabel({ sample, offset, children }: { sample: number; offset: [x: number, y: number]; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      data-sample={sample}
      data-offset={offset.join()}
      className={cn(
        styles.label,
        "font-display !pointer-events-none whitespace-nowrap text-xl leading-none tracking-normal text-bone [text-shadow:0_0_12px_#020202,0_0_12px_#020202] stage:text-[26px]",
      )}
    >
      {children}
    </span>
  );
}

/** Before the drawing starts, and in the picture: where the car is when it does. */
const START = startMotion(LAP, START_S);
const PEDALS = { throttle: START.throttle, brake: START.brake };

const box = "border border-bone/35 bg-background/80 px-2.5 py-2 stage:px-[15px] stage:pb-2.5 stage:pt-[9px]";
const name = "font-display block text-[13px] leading-none tracking-[0.09em] text-[#a59f94] stage:text-[15px]";
const figure =
  "inline-block text-right font-mono text-[28px] font-extrabold leading-none tracking-[-0.05em] text-[#fff8ea] [text-shadow:0_0_22px_#ede8de8c,0_0_4px_#ede8de66] stage:text-[50px]";

/** What the car is doing right now, for the `drive` scene. */
export function Readouts({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("mt-5 flex items-stretch gap-2 stage:mt-0 stage:gap-3", className)}>
      <div className={box}>
        <span className={name}>Speed</span>
        <span data-read="speed" className={cn(figure, "min-w-[3ch]")}>
          {Math.round(START.speed)}
        </span>
        <span className="ml-1.5 font-mono text-[13px] font-bold text-[#cfc8bb] stage:text-[19px]">km/h</span>
      </div>
      <div className={box}>
        <span className={name}>Gear</span>
        <span data-read="gear" className={figure}>
          {START.gear}
        </span>
      </div>
      <div className={box}>
        <span className={name}>Pedals</span>
        <span className="mt-2 flex items-end gap-2">
          {(["throttle", "brake"] as const).map((pedal) => (
            <span key={pedal} className="flex h-7 w-[11px] border border-bone/35 p-0.5 stage:h-[42px] stage:w-4">
              <span
                data-bar={pedal}
                style={{ scale: `1 ${PEDALS[pedal] / 100}` }}
                className="size-full origin-bottom bg-bone shadow-[0_0_12px_#ede8de80]"
              />
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
