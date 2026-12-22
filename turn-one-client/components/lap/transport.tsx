"use client";

import { useRef } from "react";

import { useUnits } from "@/hooks/use-units";
import { LEVEL_S } from "@/lib/lap/corners";
import { formatLapTime, formatMetres, formatSigned } from "@/lib/lap/format";
import { valueAt } from "@/lib/lap/lap";
import type { LapState } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import { inUnit, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

import { Select } from "@/components/workbench/select";
import { useLapChange, useLapState, useLapStore } from "./use-lap";

const RATES = [1, 2, 4, 8].map((value) => ({ value, label: `${value}×` }));

const READOUTS: { name: string; width: string; read: (lap: LapView, at: number, speed: Unit) => string }[] = [
  { name: "Time", width: "3.3em", read: (lap, at) => formatLapTime(valueAt(lap, lap.time, at) * 1000, 2) },
  { name: "Gap", width: "2.4em", read: (lap, at) => formatSigned(valueAt(lap, lap.delta, at)) },
  { name: "Speed", width: "1.7em", read: (lap, at, speed) => inUnit(speed, valueAt(lap, lap.speed, at)) },
  { name: "Throttle", width: "2.6em", read: (lap, at) => `${Math.round(valueAt(lap, lap.throttle, at))} %` },
  { name: "Brake", width: "2.6em", read: (lap, at) => `${Math.round(valueAt(lap, lap.brake, at))} %` },
  { name: "Gear", width: "0.6em", read: (lap, at) => String(lap.gear[Math.round(at / lap.stepM)]) },
];

/** Plays the lap, and moves through it by hand or with the arrow keys. */
export function Transport({ className, hasSteps = false }: { className?: string; /** Buttons to the corner before and after. */ hasSteps?: boolean }) {
  const store = useLapStore();
  const { lap } = store;
  const { speed } = useUnits();
  const playing = useLapState((s) => s.playing);
  const rate = useLapState((s) => s.rate);
  const shown = lap.refNumber === null ? READOUTS.filter((r) => r.name !== "Gap") : READOUTS;
  const range = useRef<HTMLInputElement>(null);
  const needle = useRef<HTMLSpanElement>(null);
  const frame = useRef<HTMLSpanElement>(null);
  const readouts = useRef<(HTMLElement | null)[]>([]);

  const share = (metres: number) => `${((metres / lap.endM) * 100).toFixed(2)}%`;
  const frameStyle = ({ from, to }: LapState) => ({ left: share(from), width: share(to - from), opacity: to - from < lap.endM - 20 ? 1 : 0 });

  // Straight to the page: this follows the pointer and the playing lap.
  useLapChange(store, (now, before) => {
    if (now.at !== before.at) {
      if (range.current) {
        range.current.value = String(now.at);
        range.current.setAttribute("aria-valuetext", formatMetres(now.at));
      }
      if (needle.current) needle.current.style.left = share(now.at);
      shown.forEach(({ read }, i) => {
        const element = readouts.current[i];
        const text = read(lap, now.at, speed);
        if (element && element.textContent !== text) element.textContent = text;
      });
    }
    if (frame.current && (now.from !== before.from || now.to !== before.to)) {
      const { left, width, opacity } = frameStyle(now);
      Object.assign(frame.current.style, { left, width, opacity: String(opacity) });
    }
  });

  const initial = store.get();
  return (
    <div className={cn("flex h-12 flex-none items-center gap-2.5 px-2.5 font-figures text-[15px] lg:h-11 lg:gap-3.5 lg:px-3", className)}>
      <button
        type="button"
        onClick={store.togglePlay}
        className="inline-flex h-[34px] items-center gap-1.5 rounded-[3px] bg-panel-raised px-3 text-sm font-semibold transition-colors hover:bg-panel-active lg:h-[30px]"
      >
        <svg viewBox="0 0 14 14" className="size-3.5 fill-current" aria-hidden="true">
          <path d={playing ? "M1 0h4v14H1zM9 0h4v14H9z" : "M2 0l11 7-11 7z"} />
        </svg>
        <span className={hasSteps ? "max-stage:sr-only" : undefined}>{playing ? "Pause" : "Play"}</span>
      </button>
      {hasSteps && lap.corners.length ? (
        <div className="flex gap-0.5">
          {[
            { by: -1, label: "Corner before", path: "M9 2L4 7l5 5" },
            { by: 1, label: "Next corner", path: "M5 2l5 5-5 5" },
          ].map(({ by, label, path }) => (
            <button
              key={by}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => store.step(by)}
              className="grid h-[34px] w-8 place-items-center rounded-[3px] bg-panel-raised transition-colors hover:bg-panel-active lg:h-[30px] lg:w-7"
            >
              <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3.5 fill-none stroke-current stroke-2">
                <path d={path} />
              </svg>
            </button>
          ))}
        </div>
      ) : null}
      <Select label="Playback speed" hideLabel value={rate} options={RATES} onChange={(value) => store.set({ rate: value })} />

      <div className="relative h-7 min-w-16 flex-1 rounded-[3px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
        <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-[#2b2b2b]" />
        {lap.corners.map((c) => (
          <span
            key={c.number}
            className={cn("absolute top-1/2 h-1.5 -translate-y-1/2", c.lossS > LEVEL_S ? "bg-lost" : c.lossS < -LEVEL_S ? "bg-gained" : "bg-[#6a6a6a]")}
            style={{ left: share(c.fromM), width: `calc(${share(c.toM - c.fromM)} - 1px)` }}
          />
        ))}
        <span ref={frame} className="absolute inset-y-1.5 border-[1.5px] border-ink" style={frameStyle(initial)} />
        <span ref={needle} className="absolute inset-y-0 -ml-px w-[3px] bg-ink" style={{ left: share(initial.at) }} />
        <input
          ref={range}
          type="range"
          aria-label="Position on the lap"
          aria-valuetext={formatMetres(initial.at)}
          min={0}
          max={lap.endM}
          step={lap.stepM}
          defaultValue={initial.at}
          onChange={(e) => store.moveTo(Number(e.target.value))}
          className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
        />
      </div>

      <dl className="flex gap-2.5 lg:gap-4">
        {shown.map(({ name, width, read }, i) => (
          <div key={name} className={cn("flex gap-1.5 whitespace-nowrap", i > 1 && "hidden lg:flex")}>
            {/* On a phone there is only room for the figures. */}
            <dt className="text-ink-dim max-lg:sr-only">{name}</dt>
            <dd
              ref={(element) => {
                readouts.current[i] = element;
              }}
              className="text-right font-semibold tabular-nums"
              style={{ minWidth: width }}
            >
              {read(lap, initial.at, speed)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
