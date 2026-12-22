"use client";

import { LapWorkbench } from "@/components/lap/workbench";
import { LAP } from "@/lib/lap/sample";

/** The app's lap page in one box, on the recorded lap. */
export function SampleLapTool({ name, against }: { name: string; against: string }) {
  return (
    <LapWorkbench
      lap={LAP}
      title={
        <>
          <strong className="font-semibold text-ink">{name}.</strong> {against}
        </>
      }
      className="gutter-bleed overflow-hidden ring-1 ring-panel-active stage:mx-0 stage:h-[min(760px,84vh)] stage:rounded-[10px]"
    />
  );
}
