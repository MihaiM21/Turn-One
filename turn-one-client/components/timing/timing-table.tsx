import { Fragment, type ReactNode } from "react";

import { None } from "@/components/workbench/data-table";
import { cn } from "@/lib/utils";
import type { Driver, SessionKind } from "@/lib/timing/view";

const SEGMENT: Record<number, string> = { 2051: "bg-best", 2052: "bg-best", 2049: "bg-gained", 2048: "bg-brake" };

const TYRE: Record<Driver["tires"]["compound"], string> = {
  soft: "border-lost",
  medium: "border-brake",
  hard: "border-ink",
  intermediate: "border-gained",
  wet: "border-airflow",
};

const head = "sticky top-0 z-1 bg-background px-1.5 pb-1.5 text-[0.94em] font-medium text-ink-dim first:pl-edge last:pr-edge";
const cell = "h-[2.3em] whitespace-nowrap border-t border-panel-line px-1.5 py-0.5 first:pl-edge last:pr-edge";

interface TimingTableProps {
  drivers: Driver[];
  kind: SessionKind;
  /** The last position that goes through. */
  cutoff: number | null;
  teamColors: Record<string, string>;
  /** DRS went away with the 2026 cars. */
  hasDrs: boolean;
}

interface TimeColumn {
  title: string;
  value: (d: Driver) => ReactNode;
  className?: string;
}

export function TimingTable({ drivers, kind, cutoff, teamColors, hasDrs }: TimingTableProps) {
  const fastest = drivers.reduce<string | undefined>((best, d) => (d.bestLapTime && (!best || d.bestLapTime < best) ? d.bestLapTime : best), undefined);
  const gap: TimeColumn = { title: "Gap", value: (d) => (d.position === 1 ? "Leader" : d.gap || <None />) };
  const last: TimeColumn = { title: "Last lap", value: (d) => d.lastLapTime || <None />, className: "hidden @[520px]:table-cell" };
  const best: TimeColumn = {
    title: "Best lap",
    value: (d) => (d.bestLapTime ? <span className={cn(d.bestLapTime === fastest && "font-semibold text-best-text")}>{d.bestLapTime}</span> : <None />),
  };
  // In a race the gap comes first; against the clock, the best lap does.
  const times = kind === "race" ? [gap, last, { ...best, className: "hidden @[440px]:table-cell" }] : [best, { ...gap, className: "hidden @[400px]:table-cell" }, last];

  return (
    <table className="w-full border-collapse font-figures">
      <thead>
        <tr>
          <th scope="col" className={cn(head, "text-right")}>
            Pos
          </th>
          <th scope="col" className={cn(head, "text-left")}>
            Driver
          </th>
          {times.map((t) => (
            <th key={t.title} scope="col" className={cn(head, "text-right", t.className)}>
              {t.title}
            </th>
          ))}
          {[1, 2, 3].map((n) => (
            <th key={n} scope="col" className={cn(head, "hidden text-right @[700px]:table-cell")}>
              S{n}
            </th>
          ))}
          <th scope="col" className={cn(head, "text-right")}>
            Tyre
          </th>
        </tr>
      </thead>
      <tbody>
        {drivers.map((d) => {
          const isAway = !d.isOnTrack || d.retired;
          const isOut = d.knockedOut && kind === "qualifying";
          const state = d.retired ? "Retired" : isOut ? "Out" : !d.isOnTrack ? "Pit" : hasDrs && d.drs ? "DRS" : null;
          const sectors = [
            { time: d.sector1, isBest: d.sector1Best, segments: d.sector1Segments },
            { time: d.sector2, isBest: d.sector2Best, segments: d.sector2Segments },
            { time: d.sector3, isBest: d.sector3Best, segments: d.sector3Segments },
          ];
          return (
            <Fragment key={d.driverNumber}>
              <tr className={cn((isAway || isOut) && "text-ink-dim")}>
                <td className={cn(cell, "text-right font-semibold")}>{d.position}</td>
                <td className={cn(cell, "text-left")}>
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-[1.3em] w-[3px] flex-none" style={{ background: teamColors[d.team] ?? "var(--ink-dim)" }} />
                    <span className="w-[2ch] flex-none text-right text-ink-dim">{d.driverNumber}</span>
                    <span className="font-semibold" title={d.team}>
                      {d.driverName}
                    </span>
                    {state ? <span className="text-ink-dim">{state}</span> : null}
                  </span>
                </td>
                {times.map((t) => (
                  <td key={t.title} className={cn(cell, "text-right", t.className)}>
                    {t.value(d)}
                  </td>
                ))}
                {sectors.map((s, i) => (
                  <td key={i} className={cn(cell, "hidden text-right @[700px]:table-cell")}>
                    <span className={cn("block leading-tight", s.isBest && "font-semibold text-best-text")}>{s.time || <None />}</span>
                    <span aria-hidden="true" className="flex h-[3px] justify-end gap-px">
                      {s.segments?.map((segment, j) => (
                        <span key={j} className={cn("w-1.5", SEGMENT[segment.status] ?? "bg-panel-active")} />
                      ))}
                    </span>
                  </td>
                ))}
                <td className={cn(cell, "text-right")}>
                  <span title={`${d.tires.compound}, ${d.tires.age} laps old`} className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className={cn("grid size-[1.5em] place-items-center rounded-full border-2 text-[0.85em] font-bold", TYRE[d.tires.compound])}>
                      {d.tires.compound.charAt(0).toUpperCase()}
                    </span>
                    <span className="sr-only">{d.tires.compound} tyre, laps old:</span>
                    <span className="w-[2ch] text-ink-mid">{d.tires.age}</span>
                  </span>
                </td>
              </tr>
              {d.position === cutoff ? (
                <tr>
                  <td colSpan={9} className="border-t-2 border-lost px-edge py-0.5 text-left text-lost">
                    Below this line: out when this part ends
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
