'use client'

import { useWidth } from '@/hooks/use-width'
import { layTrack, pairColours } from '@/lib/plots/track-lay'
import type { AdvancedPlotSettings, TrackComparisonData } from '@/types/plot-types'

/** Room around the circuit, for the line's own width and the word at the start. */
const EDGE = 34

/** The circuit, each part of it in the colour of who was quicker there. */
export function TrackComparisonGraph({ data, advancedSettings }: { data: TrackComparisonData; advancedSettings?: AdvancedPlotSettings }) {
  const [width, box] = useWidth()

  const scale = advancedSettings?.textScale ?? 1
  const edge = EDGE * scale
  const showLegend = advancedSettings?.showLegend ?? true
  const height = Math.max(220, (advancedSettings?.chartHeight ?? 700) - (showLegend ? 52 * scale : 0))
  const line = (3 + 2 * (advancedSettings?.lineThickness ?? 2)) * scale

  const track = layTrack(data.telemetry, width - 2 * edge, height - 2 * edge).map((p) => ({ x: p.x + edge, y: p.y + edge }))
  const isFirst = data.telemetry.map((p) => p.fastest_driver_int === 1)
  const colours = pairColours(data.driver1_color, data.driver2_color)

  // One path for each stretch of one colour, so its ends are round and its middle has no seams. The lap is closed.
  const stretches: { first: boolean; d: string }[] = []
  const lengths = [0, 0]
  track.forEach((p, i) => {
    const next = track[(i + 1) % track.length]
    const last = stretches[stretches.length - 1]
    if (last?.first === isFirst[i]) last.d += `L${next.x.toFixed(1)} ${next.y.toFixed(1)}`
    else stretches.push({ first: isFirst[i], d: `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${next.x.toFixed(1)} ${next.y.toFixed(1)}` })
    lengths[isFirst[i] ? 0 : 1] += Math.hypot(next.x - p.x, next.y - p.y)
  })
  const share = Math.round((lengths[0] / (lengths[0] + lengths[1])) * 100)

  const [start, after] = track
  const run = start && after ? Math.hypot(after.x - start.x, after.y - start.y) || 1 : 1
  // Across the track, a little past its edges.
  const [ax, ay] = start && after ? [(-(after.y - start.y) / run) * line * 1.6, ((after.x - start.x) / run) * line * 1.6] : [0, 0]

  return (
    <div ref={box} className="w-full">
      {showLegend ? (
        <div className="flex items-center justify-center" style={{ height: 52 * scale, gap: 32 * scale, fontSize: 16 * scale }}>
          {[data.driver1, data.driver2].map((driver, i) => (
            <span key={driver} className="flex items-center" style={{ gap: 10 * scale, color: '#c9c5bb' }}>
              <span style={{ width: 22 * scale, height: 6 * scale, borderRadius: 3 * scale, background: colours[i] }} />
              <span>
                <b style={{ color: '#f2efe8' }}>{driver}</b> quicker on {i ? 100 - share : share}% of the lap
              </span>
            </span>
          ))}
        </div>
      ) : null}
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block" role="img" aria-label={`${data.driver1} quicker on ${share}% of the lap, ${data.driver2} on ${100 - share}%`}>
        <g fill="none" strokeWidth={line} strokeLinecap="round" strokeLinejoin="round">
          {stretches.map((s, i) => (
            <path key={i} d={s.d} stroke={colours[s.first ? 0 : 1]} />
          ))}
        </g>
        {start ? (
          <>
            <path d={`M${start.x - ax} ${start.y - ay}L${start.x + ax} ${start.y + ay}`} stroke="#f2efe8" strokeWidth={2.5 * scale} />
            <text x={start.x + ax * 1.7} y={start.y + ay * 1.7} fill="#a8a49a" fontSize={13 * scale} textAnchor={Math.abs(ax) < 6 ? 'middle' : ax > 0 ? 'start' : 'end'} dominantBaseline={ay > 6 ? 'hanging' : ay < -6 ? 'auto' : 'middle'}>
              Start
            </text>
          </>
        ) : null}
      </svg>
    </div>
  )
}
