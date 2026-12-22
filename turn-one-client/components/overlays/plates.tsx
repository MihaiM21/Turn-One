import type { ReactNode } from "react";

import { gearName } from "@/lib/lap/channels";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import type { BoardRow } from "@/lib/overlays";
import { PALETTE } from "@/lib/palette";
import { inUnit, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

/** What goes over a stream: figures on a black plate, readable on a phone and over any picture. */
const plate = "bg-background font-semibold leading-none text-ink";
const figures = `${plate} font-figures tabular-nums`;

function Gap({ gapS, className }: { gapS: number | null; className?: string }) {
  // A tenth of a second of nothing has no colour.
  const tone = gapS === null || Math.abs(gapS) < 0.005 ? "text-ink-dim" : gapS > 0 ? "text-lost" : "text-gained";
  return <span className={cn(tone, className)}>{gapS === null ? "–" : formatSigned(gapS)}</span>;
}

function Pedal({ percent, colour }: { percent: number; colour: string }) {
  return (
    <span className="relative h-12 w-3 bg-[#2b2b2b]">
      <span className="absolute inset-x-0 bottom-0" style={{ height: `${Math.max(0, Math.min(100, percent))}%`, backgroundColor: colour }} />
    </span>
  );
}

export interface CockpitFigures {
  speed: number;
  gear: number;
  /** % */
  throttle: number;
  brake: number;
  gapS: number | null;
}

export function CockpitPlate({ speed, gear, throttle, brake, gapS, unit }: CockpitFigures & { unit: Unit }) {
  return (
    <div className={cn(figures, "flex h-[72px] w-[420px] items-center gap-5 px-5")}>
      <span className="flex w-[118px] flex-none items-baseline justify-end gap-1.5">
        <span className="text-[42px]">{inUnit(unit, speed)}</span>
        <span className="text-[15px] text-ink-dim">{unit.name}</span>
      </span>
      <span className="grid h-12 w-11 flex-none place-items-center bg-ink text-[34px] text-black">{gearName(gear)}</span>
      <span className="flex flex-none gap-1.5">
        <Pedal percent={throttle} colour={PALETTE.ink} />
        <Pedal percent={brake} colour={PALETTE.brake} />
      </span>
      <Gap gapS={gapS} className="ml-auto text-[34px]" />
    </div>
  );
}

export interface LapFigures {
  timeS: number;
  gapS: number | null;
  lastMs: number | null;
  bestMs: number | null;
}

export function LapPlate({ timeS, gapS, lastMs, bestMs }: LapFigures) {
  return (
    <div className={cn(figures, "flex h-24 w-[320px] flex-col justify-center gap-3 px-5")}>
      <span className="flex items-baseline justify-between text-[38px]">
        {formatLapTime(timeS * 1000, 1)}
        <Gap gapS={gapS} className="text-[30px]" />
      </span>
      <span className="flex justify-between text-[17px]">
        <span>
          <span className="text-ink-dim">Last </span>
          {lastMs ? formatLapTime(lastMs) : "–"}
        </span>
        <span>
          <span className="text-ink-dim">Best </span>
          <span className="text-best-text">{bestMs ? formatLapTime(bestMs) : "–"}</span>
        </span>
      </span>
    </div>
  );
}

/** Rows there is room for under the title. */
export const BOARD_ROOM = 5;

export function BoardPlate({ title, rows }: { title: string; rows: BoardRow[] }) {
  return (
    <div className={cn(figures, "h-60 w-[360px] px-5 pt-4")}>
      <p className="truncate pb-2.5 text-[17px] text-ink-dim">{title}</p>
      {rows.length ? null : <p className="text-[20px] leading-snug">Nobody is on this board yet.</p>}
      <ol>
        {rows.map((r) => (
          <li key={r.rank} className={cn("-mx-2.5 grid h-9 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-2 px-2.5 text-[20px]", r.isOwner && "bg-ink text-black")}>
            <span className={r.isOwner ? undefined : "text-ink-dim"}>{r.rank}</span>
            <span className="truncate">{r.name}</span>
            <span>{r.value}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** When there is nothing to show yet, or no more. */
export const NotePlate = ({ children }: { children: ReactNode }) => <p className={cn(plate, "inline-block max-w-[420px] px-5 py-4 text-[17px] leading-snug")}>{children}</p>;
