import type { TyreStintEntry } from "@/types/news-types";
import type { AdvancedPlotSettings } from "@/types/plot-types";

// The colours on the side of the tyre.
const COMPOUNDS: Record<string, string> = { SOFT: "#ff3b3b", MEDIUM: "#ffd43d", HARD: "#f2efe8", INTERMEDIATE: "#22c55e", WET: "#3b82f6" };
const colourOf = (stint: TyreStintEntry) => COMPOUNDS[stint.compound.toUpperCase()] ?? stint.color ?? "#71717a";
const nameOf = (compound: string) => compound.charAt(0).toUpperCase() + compound.slice(1).toLowerCase();

/** Every driver's race as a row of tyres, in the order of the finish. */
export function TyreStintGraph({ data, advancedSettings }: { data: TyreStintEntry[]; advancedSettings?: AdvancedPlotSettings }) {
  const { showGrid = true, showLegend = true, chartHeight = 700, showDataLabels = true, textScale = 1 } = advancedSettings ?? {};
  const byDriver = new Map<string, TyreStintEntry[]>();
  for (const stint of data) byDriver.set(stint.driver, [...(byDriver.get(stint.driver) ?? []), stint]);
  const rows = [...byDriver].sort(([, a], [, b]) => (a[0].position ?? 99) - (b[0].position ?? 99));

  const laps = Math.max(1, ...data.map((s) => s.end_lap));
  const at = (lap: number) => `${(lap / laps) * 100}%`;
  const ticks = Array.from({ length: Math.floor(laps / 10) }, (_, i) => (i + 1) * 10);
  const text = Math.min(15, Math.max(10, (chartHeight / (rows.length + 4)) * 0.62)) * textScale;
  const columns = { display: "grid", gridTemplateColumns: `2.2em 3em minmax(0,1fr) 4.4em`, columnGap: "0.8em", alignItems: "center" } as const;

  return (
    <div className="flex flex-col" style={{ height: chartHeight, fontSize: text, color: "#a8a49a" }}>
      {showLegend ? (
        <div className="flex flex-none flex-wrap" style={{ gap: "0.4em 1.6em", padding: "0.3em 0 0.7em 6.8em" }}>
          {[...new Set(data.map((s) => s.compound.toUpperCase()))].map((compound) => (
            <span key={compound} className="flex items-center" style={{ gap: "0.55em", color: "#c9c5bb" }}>
              <span style={{ width: "1.5em", height: "0.7em", borderRadius: 2, background: COMPOUNDS[compound] ?? "#71717a" }} />
              {nameOf(compound)}
            </span>
          ))}
        </div>
      ) : null}
      <ol className="flex min-h-0 flex-1 flex-col" style={{ gap: "clamp(2px, 0.35em, 6px)" }}>
        {rows.map(([driver, stints]) => (
          <li key={driver} className="min-h-0 flex-1" style={columns}>
            <span className="text-right">{stints[0].position}</span>
            <b style={{ color: "#f2efe8" }}>{driver}</b>
            <span className="relative h-full overflow-hidden" style={{ borderRadius: 3, background: "#f2efe80d" }}>
              {stints.map((s) => (
                <span
                  key={s.stint_number}
                  title={`${nameOf(s.compound)}, laps ${s.start_lap} to ${s.end_lap}, ${s.tyre_life_end} laps old at the end`}
                  className="absolute inset-y-0 flex items-center justify-center font-semibold text-black"
                  style={{ left: at(s.start_lap - 1), width: `calc(${at(s.end_lap - s.start_lap + 1)} - 2px)`, background: colourOf(s), fontSize: "0.86em" }}
                >
                  {showDataLabels && s.end_lap - s.start_lap >= laps * 0.05 ? s.end_lap - s.start_lap + 1 : null}
                </span>
              ))}
            </span>
            <span className="whitespace-nowrap">{stints.length === 2 ? "1 stop" : `${stints.length - 1} stops`}</span>
          </li>
        ))}
      </ol>
      {showGrid ? (
        <div aria-hidden="true" className="flex-none" style={{ ...columns, height: "1.9em" }}>
          <span className="relative h-full" style={{ gridColumn: 3 }}>
            {ticks.map((lap) => (
              <span key={lap} className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap" style={{ left: at(lap) }}>
                {lap === 10 ? "Lap 10" : lap}
              </span>
            ))}
          </span>
        </div>
      ) : null}
    </div>
  );
}
