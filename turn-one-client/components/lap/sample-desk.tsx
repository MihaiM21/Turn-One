"use client";

import { LAP } from "@/lib/lap/sample";

import { LapDesk, LapGap } from "./desk";

export function SampleLapDesk() {
  return (
    <LapDesk
      lap={LAP}
      page="sample"
      head={
        <div className="flex min-w-0 flex-1 items-baseline gap-2.5 px-1.5 max-stage:px-3 max-stage:pb-2.5">
          <h1 className="truncate text-[17px] font-semibold text-ink">Sample: Paul Ricard, lap {LAP.number}</h1>
          <span className="truncate text-ink-dim max-xl:hidden">against lap {LAP.refNumber}</span>
          <LapGap lap={LAP} />
        </div>
      }
    />
  );
}
