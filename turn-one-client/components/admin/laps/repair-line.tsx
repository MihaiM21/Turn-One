"use client";

import { useState } from "react";

import { linkClass } from "@/components/workbench/button";
import { toolClass } from "@/components/workbench/panel";
import { isRunning, OUTCOME_WORDS, PROBLEMS, repairLine, type RepairJob } from "@/lib/admin/laps";
import { cn } from "@/lib/utils";

/** How far a repair is, and when it is over, what became of each lap. */
export function RepairLine({ job, onHide, onPick }: { job: RepairJob; onHide: () => void; onPick: (id: string) => void }) {
  const [isOpen, setOpen] = useState(false);
  const running = isRunning(job);
  return (
    <div className="mx-3 mb-3 border-y border-panel-line py-2">
      <p role="status" className={cn("leading-snug", job.state === "failed" ? "text-lost" : "text-ink")}>
        {repairLine(job)}
      </p>
      {running ? (
        <div role="progressbar" aria-label="Repair" aria-valuemin={0} aria-valuemax={job.total} aria-valuenow={job.done} className="mt-1.5 h-[3px] bg-panel-active">
          <div className="h-full bg-ink transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${job.total ? (job.done / job.total) * 100 : 0}%` }} />
        </div>
      ) : (
        <div className="mt-1 flex items-center justify-between gap-3">
          {job.results.length ? (
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} className={linkClass}>
              {isOpen ? "Close the list" : "What happened to each"}
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={onHide} className={toolClass}>
            Hide
          </button>
        </div>
      )}
      {isOpen && !running ? (
        <ul className="mt-1.5 max-h-60 overflow-auto [scrollbar-width:thin]">
          {job.results.map((r) => (
            <li key={r.lapId} className="border-t border-panel-line py-1.5 leading-snug">
              <button type="button" onClick={() => onPick(r.lapId)} className="text-left font-semibold text-ink hover:underline">
                {r.driver}, {r.track}, lap {r.lapNumber}
              </button>
              <span className={cn("ml-2", r.outcome === "fixed" ? "text-gained" : r.outcome === "failed" ? "text-lost" : "text-ink-mid")}>{OUTCOME_WORDS[r.outcome]}</span>
              {r.note ? <p className="text-ink-mid">{r.note}</p> : null}
              {r.problemsLeft.length ? <p className="text-ink-dim">Still: {r.problemsLeft.map((p) => PROBLEMS[p].short.toLowerCase()).join(", ")}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
