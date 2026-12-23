import { driverName } from "@/lib/f1/driver-names"
import type { ResultRow, ThrottleRow, TopSpeedRow } from "@/lib/plots/server-fetch"

// Server-rendered tables: the same data the charts draw, as real HTML so it is
// in the first response (crawlable, readable without JS, usable by screen
// readers). The charts below them are the visual layer, not the only copy.

// The look of the app's tables (components/workbench/data-table), with a caption and a row header.
const th = "px-2 pb-1.5 text-left align-bottom text-[0.94em] font-medium leading-tight text-ink-dim first:pl-0 last:pr-0"
const td = "h-9 border-t border-[#2e2e2e] px-2 py-1 text-ink first:pl-0 last:pr-0"
const num = `${td} whitespace-nowrap text-right`
const table = "w-full border-collapse font-figures text-base tabular-nums"

function Swatch({ color }: { color?: string }) {
  return <span aria-hidden className="mr-2 inline-block h-2.5 w-2.5 align-middle" style={{ backgroundColor: color || "var(--ink-dim)" }} />
}

export function ResultsTable({ rows, caption }: { rows: ResultRow[]; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={table}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={th}>Pos</th>
            <th scope="col" className={th}>Driver</th>
            <th scope="col" className={`${th} max-sm:hidden`}>Team</th>
            <th scope="col" className={`${th} text-right`}>Lap time</th>
            <th scope="col" className={`${th} text-right`}>Gap</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.Driver}-${i}`}>
              <td className={`${td} w-10 text-ink-dim`}>{i + 1}</td>
              <th scope="row" className={`${td} text-left font-semibold`}>
                <Swatch color={r.Color} />
                {driverName(r.Driver)} <span className="font-normal text-ink-dim max-sm:hidden">{r.Driver}</span>
              </th>
              <td className={`${td} max-sm:hidden`}>{r.Team ?? "—"}</td>
              <td className={num}>{r.LapTime}</td>
              <td className={num}>{i === 0 ? "—" : `+${r.LapTimeDelta.toFixed(3)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function TopSpeedTable({ rows }: { rows: TopSpeedRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className={table}>
        <caption className="sr-only">Highest recorded speed per team, in km/h</caption>
        <thead>
          <tr>
            <th scope="col" className={th}>Pos</th>
            <th scope="col" className={th}>Team</th>
            <th scope="col" className={`${th} text-right`}>Top speed (km/h)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.team}-${i}`}>
              <td className={`${td} w-10 text-ink-dim`}>{i + 1}</td>
              <th scope="row" className={`${td} text-left font-semibold`}>
                <Swatch color={r.color} />
                {r.team}
              </th>
              <td className={num}>{r.speed.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ThrottleTable({ rows }: { rows: ThrottleRow[] }) {
  const sorted = [...rows].sort((a, b) => b.throttle - a.throttle)
  return (
    <div className="overflow-x-auto">
      <table className={table}>
        <caption className="sr-only">Average throttle application per driver, in percent</caption>
        <thead>
          <tr>
            <th scope="col" className={th}>Pos</th>
            <th scope="col" className={th}>Driver</th>
            <th scope="col" className={`${th} text-right`}>Avg. throttle (%)</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={`${r.driver}-${i}`}>
              <td className={`${td} w-10 text-ink-dim`}>{i + 1}</td>
              <th scope="row" className={`${td} text-left font-semibold`}>
                <Swatch color={r.color} />
                {driverName(r.driver)} <span className="font-normal text-ink-dim max-sm:hidden">{r.driver}</span>
              </th>
              <td className={num}>{r.throttle.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
