import type { AdvancedPlotSettings } from '@/types/plot-types'
import type { PitStrategyData } from '@/types/plot-types-v2'

const seconds = (value: number) => value.toFixed(1)

/** Every stop as a bar, the quickest first, beside what each team took on average and the undercuts that worked. */
export function PitStrategyGraph({ data, advancedSettings }: { data: PitStrategyData; advancedSettings?: AdvancedPlotSettings }) {
  const { chartHeight = 700, textScale = 1, showLegend = true } = advancedSettings ?? {}
  // A drive-through has no tyres in it.
  const stops = data.stops.filter((s) => !s.drive_through && s.pit_lane_time_s > 0).sort((a, b) => a.pit_lane_time_s - b.pit_lane_time_s)
  const teams = [...(data.summary?.avg_stop_by_team ?? [])].sort((a, b) => a.avg_pit_lane_time_s - b.avg_pit_lane_time_s)
  const undercuts = (data.undercuts ?? []).filter((u) => u.worked && u.attacker && (u.defender || u.attacked))
  const slowest = stops[stops.length - 1]?.pit_lane_time_s ?? 1
  const text = Math.min(14, Math.max(10, ((chartHeight - 40) / Math.max(stops.length, 1)) * 0.68)) * textScale

  return (
    <div className="@container" style={{ minHeight: chartHeight, fontSize: text, color: '#a8a49a' }}>
      <div className="grid gap-x-10 gap-y-6 @[640px]:grid-cols-2">
        <section>
          <h3 className="pb-2 text-title font-semibold text-ink">Time in the pit lane, every stop</h3>
          <ol className="flex flex-col" style={{ height: chartHeight - 40 }}>
            {stops.map((stop, i) => (
              <li key={`${stop.driver}-${stop.stop_n}`} className="grid min-h-0 flex-1 items-center" style={{ gridTemplateColumns: '2.8em 4em minmax(0,1fr) 3em', columnGap: '0.6em' }}>
                <b style={{ color: '#f2efe8' }}>{stop.driver}</b>
                <span className="whitespace-nowrap">Lap {stop.lap}</span>
                <span className="h-[62%] rounded-chip" style={{ width: `${(stop.pit_lane_time_s / slowest) * 100}%`, background: i ? '#f2efe84d' : 'var(--best)' }} />
                <span className="text-right" style={{ color: '#f2efe8' }}>
                  {seconds(stop.pit_lane_time_s)}
                </span>
              </li>
            ))}
          </ol>
        </section>
        <div className="space-y-7">
          {teams.length ? (
            <section>
              <h3 className="pb-2 text-title font-semibold text-ink">Each team, on average</h3>
              <ol className="space-y-1 text-body">
                {teams.map((team, i) => (
                  <li key={team.team} className="grid items-center gap-x-2.5" style={{ gridTemplateColumns: '8.6em minmax(0,1fr) 3em' }} title={`${team.n_stops} stops`}>
                    <span className="truncate text-ink">{team.team}</span>
                    <span className="h-3.5 rounded-chip" style={{ width: `${(team.avg_pit_lane_time_s / slowest) * 100}%`, background: i ? '#f2efe84d' : 'var(--best)' }} />
                    <span className="text-right text-ink">{seconds(team.avg_pit_lane_time_s)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {undercuts.length ? (
            <section>
              <h3 className="pb-1 text-title font-semibold text-ink">Undercuts that worked</h3>
              <ul className="divide-y divide-panel-line text-body text-ink-mid">
                {undercuts.map((u, i) => (
                  <li key={i} className="flex justify-between gap-4 py-1.5">
                    <span>
                      <b className="text-ink">{u.attacker}</b> stopped first and passed <b className="text-ink">{String(u.defender ?? u.attacked)}</b>
                    </span>
                    {typeof u.gain_s === 'number' ? <span className="whitespace-nowrap text-gained">{seconds(Math.abs(u.gain_s))} s gained</span> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {showLegend ? <p className="text-body text-ink-dim">Seconds from the pit entry to the exit, not only the time standing still. Purple is the quickest.</p> : null}
        </div>
      </div>
    </div>
  )
}
