"use client";

import { barCell, barMarkWide, barTitle } from "@/components/shell/bar";
import { LAP } from "@/lib/lap/sample";
import { cn } from "@/lib/utils";

import { LapDesk, LapGap } from "./desk";

export function SampleLapDesk() {
  return (
    <LapDesk
      lap={LAP}
      page="sample"
      head={
        <div data-crowded className="flex min-w-0 flex-1 items-center gap-2.5 max-stage:px-3 max-stage:pb-2.5">
          <h1 className={cn("min-w-0 px-1.5", barCell, barMarkWide)}>
            <span className={cn("truncate py-1 group-has-[[data-crowded]]/bar:max-xl:text-[22px]", barTitle)}>Sample: Paul Ricard, lap {LAP.number}</span>
          </h1>
          <span className="truncate text-ink-dim max-xl:hidden">against lap {LAP.refNumber}</span>
          <LapGap lap={LAP} />
        </div>
      }
    />
  );
}
