"use client";

import { Panel, PanelNote } from "@/components/workbench/panel";
import { useCircuitData } from "@/hooks/useCircuitData";
import { cn } from "@/lib/utils";
import { fit, trackIndex } from "@/lib/timing/track";
import { shortName, type Driver, type Session } from "@/lib/timing/view";
import { TIMING_PANELS } from "@/lib/workbench/levels";

const WIDTH = 400;
const HEIGHT = 300;

export function TrackPanel({ drivers, session, teamColors }: { drivers: Driver[]; session?: Session; teamColors: Record<string, string> }) {
  const { data: circuit, loading, error } = useCircuitData(session?.location, session?.year);
  const place = circuit && fit(circuit.x, circuit.y, WIDTH, HEIGHT);
  const away = drivers.filter((d) => !d.isOnTrack || d.retired);
  const color = (d: Driver) => teamColors[d.team] ?? "var(--ink-dim)";

  return (
    <Panel title={TIMING_PANELS.track} className="flex-1" drawing>
      <div className="flex size-full flex-col">
        {circuit && place ? (
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${circuit.circuitName}, with the cars on it`} className="min-h-0 w-full flex-1 font-figures">
            <polyline
              points={circuit.x.map((x, i) => `${place(x, circuit.y[i]).x.toFixed(1)},${place(x, circuit.y[i]).y.toFixed(1)}`).join(" ")}
              fill="none"
              strokeWidth={5}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="stroke-panel-active"
            />
            {drivers
              .filter((d) => d.isOnTrack && !d.retired)
              .map((d, i) => {
                const at = trackIndex(circuit.miniSectorsIndexes, circuit.x.length, d.sector1Segments, d.sector2Segments, d.sector3Segments);
                const { x, y } = place(circuit.x[at], circuit.y[at]);
                return (
                  <g key={d.driverNumber}>
                    <circle cx={x} cy={y} r={5} fill={color(d)} />
                    {/* Above and below in turn, so neighbours don't cover each other. */}
                    <text x={x} y={y + (i % 2 ? 15 : -9)} textAnchor="middle" fontSize={9} fontWeight={600} strokeWidth={2.5} paintOrder="stroke" className="fill-ink stroke-background">
                      {shortName(d)}
                    </text>
                  </g>
                );
              })}
          </svg>
        ) : (
          <div className="flex-1">
            <PanelNote>{loading ? "Loading the circuit …" : error ? "We have no drawing of this circuit." : "No circuit yet."}</PanelNote>
          </div>
        )}
        {away.length ? (
          <p className="flex-none px-edge pb-2 font-figures text-ink-dim">
            Not on track:{" "}
            {away.map((d, i) => (
              <span key={d.driverNumber} className={cn(!d.retired && "text-ink-mid")}>
                {i ? ", " : ""}
                {shortName(d)}
                {d.retired ? " (retired)" : ""}
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </Panel>
  );
}
