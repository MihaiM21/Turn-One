"use client";

import { useMemo, useState } from "react";

import { useCursorSync } from "@/components/dashboard/simracing/charts/uplot";
import { Choice, Choices } from "@/components/workbench/choices";
import { None } from "@/components/workbench/data-table";
import { PanelNote } from "@/components/workbench/panel";
import { useUnits } from "@/hooks/use-units";
import { formatSigned } from "@/lib/lap/format";
import { cornerDeltas } from "@/lib/simracing/lap-telemetry";
import type { CornerCompareDto, LapCornerDto } from "@/lib/simracing/protocol";
import { inUnit, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

export interface CornerTableLap {
  id: string;
  label: string;
  color: string;
}

type SortKey = "timeLost" | "apexSpeed" | "braking";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "timeLost", label: "Time" },
  { key: "apexSpeed", label: "Slowest speed" },
  { key: "braking", label: "Braking" },
];

const FIELD = { timeLost: "timeDeltaMs", apexSpeed: "minSpeedDeltaKmh", braking: "brakingPointDeltaM" } as const;

/**
 * Corner by corner, the biggest difference of the chosen kind first. Picking a corner zooms the traces to it.
 * `laps` lines up with `data.rows[].perLap`, the reference first.
 */
export function CornerTable({ data, laps }: { data: CornerCompareDto; laps: CornerTableLap[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("timeLost");
  const { distance, setZoom } = useCursorSync();
  const { speed } = useUnits();

  const ranked = useMemo(() => {
    const deltas = cornerDeltas(data.rows);
    return data.rows
      .map((row, i) => {
        const others = deltas[i][FIELD[sortKey]].slice(1).filter((v): v is number => v != null);
        return { row, delta: deltas[i], score: others.length ? Math.max(...others.map(Math.abs)) : -1 };
      })
      .sort((a, b) => b.score - a.score);
  }, [data.rows, sortKey]);

  if (!data.rows.length) return <PanelNote>No corners match between these laps.</PanelNote>;

  return (
    <>
      <Choices label="Sort the corners by">
        {SORTS.map((s) => (
          <Choice key={s.key} name={s.label} isOn={sortKey === s.key} onClick={() => setSortKey(s.key)} />
        ))}
      </Choices>
      <table className="w-full border-collapse font-figures">
        <thead>
          <tr className="text-ink-dim">
            <th scope="col" className="sticky top-0 z-1 bg-background pb-1.5 pl-edge pr-2.5 text-left font-medium">
              Corner
            </th>
            {laps.map((l, i) => (
              <th key={l.id} scope="col" className="sticky top-0 z-1 whitespace-nowrap bg-background pb-1.5 pr-edge text-left font-medium">
                <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-full" style={{ background: l.color }} />
                {l.label}
                {i === 0 ? ", reference" : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ranked.map(({ row, delta }) => {
            const ref = row.perLap[0];
            const isAt = distance != null && ref != null && distance >= ref.entryM && distance <= ref.exitM;
            const zoom = () => ref && setZoom([ref.entryM - 80, ref.exitM + 80]);
            const name = row.name ?? `T${row.refIndex + 1}`;
            return (
              <tr key={row.refIndex} onClick={zoom} className={cn("cursor-pointer border-t border-panel-line align-top hover:bg-panel", isAt && "bg-panel-raised hover:bg-panel-raised")}>
                <th scope="row" className="py-1.5 pl-edge pr-2.5 text-left font-semibold">
                  <button type="button" className="min-h-6 max-lg:min-h-11" aria-label={`Zoom the traces to ${name}`} onClick={(e) => (e.stopPropagation(), zoom())}>
                    {name}
                  </button>
                </th>
                {laps.map((l, i) => {
                  const corner = row.perLap[i];
                  return (
                    <td key={l.id} className="whitespace-nowrap py-1.5 pr-edge">
                      {corner ? (
                        <Cell
                          corner={corner}
                          unit={speed}
                          delta={i === 0 ? null : { speed: delta.minSpeedDeltaKmh[i], brake: delta.brakingPointDeltaM[i], throttle: delta.throttleOnDeltaM[i], time: delta.timeDeltaMs[i] }}
                        />
                      ) : (
                        <None />
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

interface Deltas {
  speed: number | null;
  brake: number | null;
  throttle: number | null;
  time: number | null;
}

function Cell({ corner, unit, delta }: { corner: LapCornerDto; unit: Unit; delta: Deltas | null }) {
  const braking = corner.brakingPointM != null ? corner.apexM - corner.brakingPointM : null;
  const throttle = corner.throttleOnM != null ? corner.throttleOnM - corner.apexM : null;
  return (
    <div className="leading-snug">
      <p>
        {(corner.timeInCornerMs / 1000).toFixed(3)} s{delta ? <Difference value={delta.time == null ? null : delta.time / 1000} digits={3} isLessBetter /> : null}
      </p>
      <p>
        {inUnit(unit, corner.minSpeedKmh)} {unit.name}
        {delta ? <Difference value={delta.speed == null ? null : unit.of(delta.speed)} digits={1} /> : null}
      </p>
      <p className="text-ink-dim">
        Brakes {braking == null ? "–" : `${braking.toFixed(0)} m`} before
        {delta ? <Difference value={delta.brake} digits={0} /> : null}
      </p>
      <p className="text-ink-dim">
        Power {throttle == null ? "–" : `${throttle.toFixed(0)} m`} after
        {delta ? <Difference value={delta.throttle} digits={0} isLessBetter /> : null}
      </p>
    </div>
  );
}

/** Green when it favours this lap, red when it costs it. */
function Difference({ value, digits, isLessBetter = false }: { value: number | null; digits: number; isLessBetter?: boolean }) {
  if (value == null) return null;
  const isEven = Number(Math.abs(value).toFixed(digits)) === 0;
  return <span className={cn("ml-1.5", isEven ? "text-ink-dim" : value > 0 !== isLessBetter ? "text-gained" : "text-lost")}>{formatSigned(value, digits)}</span>;
}
