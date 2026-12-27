import type { AdvancedPlotSettings } from '@/types/plot-types'
import type { RacePaceHeatmapData } from '@/types/plot-types-v2'

// From the colour of the screen to green or red, so an ordinary lap stays dark and the others light up.
const ORDINARY = [38, 38, 36]
const QUICK = [0, 214, 70]
const SLOW = [255, 64, 80]
const PIT = '#6b6a66'
const SAFETY_CAR = '#e2a50e'

const shade = (share: number) => {
  const to = share < 0 ? QUICK : SLOW
  // The root lifts small differences, which are most of them.
  const t = Math.min(1, Math.sqrt(Math.abs(share)))
  return `rgb(${ORDINARY.map((from, i) => Math.round(from + (to[i] - from) * t)).join(' ')})`
}

/** Every lap of every driver against the typical lap of the field at that moment. */
export function RacePaceHeatmapGraph({ data, advancedSettings }: { data: RacePaceHeatmapData; advancedSettings?: AdvancedPlotSettings }) {
  const { chartHeight = 700, textScale = 1, showLegend = true } = advancedSettings ?? {}
  const laps = data.laps
  const safetyCar = new Set(data.sc_laps ?? [])
  // The one lap in twenty that is furthest off would leave the rest without colour.
  const sizes = data.drivers
    .flatMap((d) => (data.grid[d] ?? []).filter((v, i): v is number => v !== null && !data.pit_laps?.[d]?.includes(laps[i])))
    .map(Math.abs)
    .sort((a, b) => a - b)
  const most = sizes[Math.floor(sizes.length * 0.95)] || 1

  const text = Math.min(14, Math.max(10, (chartHeight / (data.drivers.length + 4)) * 0.62)) * textScale
  const columns = { display: 'grid', gridTemplateColumns: `3.2em repeat(${laps.length}, minmax(0, 1fr))` }
  const legend: [string, string][] = [
    [shade(-1), 'Quicker than the field'],
    [shade(0), 'As quick'],
    [shade(1), 'Slower'],
    [PIT, 'Pit stop'],
    ...(safetyCar.size ? [[SAFETY_CAR, 'Safety car'] as [string, string]] : []),
  ]

  return (
    <div className="flex flex-col" style={{ height: chartHeight, fontSize: text, color: '#a8a49a' }}>
      {showLegend ? (
        <div className="flex flex-none flex-wrap" style={{ gap: '0.4em 1.6em', padding: '0.3em 0 0.8em 3.2em' }}>
          {legend.map(([colour, name]) => (
            <span key={name} className="flex items-center" style={{ gap: '0.55em', color: '#c9c5bb' }}>
              <span style={{ width: '0.9em', height: '0.9em', borderRadius: 2, background: colour, boxShadow: 'inset 0 0 0 1px #f2efe826' }} />
              {name}
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col">
        {data.drivers.map((driver) => (
          <div key={driver} className="min-h-0 flex-1" style={columns}>
            <b className="self-center" style={{ color: '#f2efe8' }}>
              {driver}
            </b>
            {laps.map((lap, i) => {
              const off = data.grid[driver]?.[i] ?? null
              const isPit = data.pit_laps?.[driver]?.includes(lap)
              const said = off === null ? 'no time' : `${off > 0 ? '+' : '−'}${Math.abs(off).toFixed(3)} s`
              return (
                <span
                  key={lap}
                  title={`${driver}, lap ${lap}: ${said}${isPit ? ', pit stop' : safetyCar.has(lap) ? ', safety car' : ''}`}
                  style={{ margin: '0 1px 1px 0', borderRadius: 1, background: isPit ? PIT : safetyCar.has(lap) ? SAFETY_CAR : off === null ? 'transparent' : shade(off / most) }}
                />
              )
            })}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex-none" style={{ ...columns, height: '1.9em' }}>
        <span />
        {laps.map((lap) => (
          <span key={lap} className="relative">
            {lap % 10 === 0 ? <span className="absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap">{lap === 10 ? 'Lap 10' : lap}</span> : null}
          </span>
        ))}
      </div>
    </div>
  )
}
