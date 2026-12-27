'use client'

import { useWidth } from '@/hooks/use-width'
import { gearToColor, speedToColor } from '@/lib/color-scale'
import { layTrack, turnPoint } from '@/lib/plots/track-lay'
import type { AdvancedPlotSettings } from '@/types/plot-types'
import type { TrackMapData } from '@/types/plot-types-v2'

const EDGE = 40
const GEARS = [1, 2, 3, 4, 5, 6, 7, 8]

interface Corner {
  x: number
  y: number
  number?: number
}

const isCorner = (corner: unknown): corner is Corner => typeof (corner as Corner | null)?.x === 'number' && typeof (corner as Corner).y === 'number'

const lapTime = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(3).padStart(6, '0')}`

/** One lap on the circuit, in the colours of its speed or its gears, with the braking under it. */
export function TrackMapGraph({ data, advancedSettings }: { data: TrackMapData; advancedSettings?: AdvancedPlotSettings }) {
  const [width, box] = useWidth()
  const scale = advancedSettings?.textScale ?? 1
  const edge = EDGE * scale
  const showLegend = advancedSettings?.showLegend ?? true
  const legendHeight = showLegend ? 48 * scale : 0
  const height = Math.max(220, (advancedSettings?.chartHeight ?? 700) - legendHeight)
  const line = (2 + 2 * (advancedSettings?.lineThickness ?? 2)) * scale

  // The circuit comes turned by `rotation`, the lap doesn't.
  const { rotation = 0, corners: raw = [] } = (data.circuit ?? {}) as { rotation?: number; corners?: unknown[] }
  const corners = raw.filter(isCorner)
  const laid = layTrack([...data.points, ...corners.map((c) => turnPoint(c, rotation))], width - 2 * edge, height - 2 * edge).map((p) => ({ x: p.x + edge, y: p.y + edge }))
  const track = laid.slice(0, data.points.length)

  const speeds = data.points.map((p) => p.speed)
  const [slowest, fastest] = speeds.reduce(([lo, hi], v) => [Math.min(lo, v), Math.max(hi, v)], [Infinity, -Infinity])
  const colourAt = (i: number) => (data.color_by === 'gear' ? gearToColor(data.points[i].gear) : speedToColor(data.points[i].speed, slowest, fastest))
  const path = (from: number, to: number) => `M${track.slice(from, to + 1).map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`

  return (
    <div ref={box} className="w-full" style={{ fontSize: 14 * scale, color: '#c9c5bb' }}>
      {showLegend ? (
        <div className="flex flex-wrap items-center justify-center" style={{ height: legendHeight, gap: `0 ${26 * scale}px` }}>
          <span>
            <b style={{ color: '#f2efe8' }}>{data.driver}</b> {lapTime(data.lap_time_s)}
          </span>
          {data.color_by === 'gear' ? (
            <span className="flex items-center" style={{ gap: 9 * scale }}>
              Gear
              {GEARS.map((gear) => (
                <span key={gear} className="flex items-center" style={{ gap: 4 * scale }}>
                  <span style={{ width: 10 * scale, height: 10 * scale, borderRadius: 2, background: gearToColor(gear) }} />
                  {gear}
                </span>
              ))}
            </span>
          ) : (
            <span className="flex items-center" style={{ gap: 9 * scale }}>
              {Math.round(slowest)}
              <span style={{ width: 130 * scale, height: 6 * scale, borderRadius: 3 * scale, background: `linear-gradient(to right, ${[0, 0.5, 1].map((t) => speedToColor(t, 0, 1)).join(', ')})` }} />
              {Math.round(fastest)} km/h
            </span>
          )}
          <span className="flex items-center" style={{ gap: 9 * scale }}>
            <span style={{ width: 22 * scale, height: 12 * scale, borderRadius: 6 * scale, background: '#f2efe8', opacity: 0.35 }} />
            Braking
          </span>
        </div>
      ) : null}
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block" role="img" aria-label={`The fastest lap of ${data.driver} on the circuit`}>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {(data.braking_segments ?? []).map((zone) =>
            track[zone.start_idx] && track[zone.end_idx] ? <path key={zone.start_idx} d={path(zone.start_idx, Math.max(zone.end_idx, zone.start_idx + 1))} stroke="#f2efe8" strokeOpacity={0.35} strokeWidth={line * 2.6} /> : null,
          )}
          {track.map((_, i) => (i ? <path key={i} d={path(i - 1, i)} stroke={colourAt(i)} strokeWidth={line} /> : null))}
          {track.length ? <path d={`M${track[track.length - 1].x} ${track[track.length - 1].y}L${track[0].x} ${track[0].y}`} stroke={colourAt(0)} strokeWidth={line} /> : null}
        </g>
        <g fill="#a8a49a" fontSize={13 * scale} textAnchor="middle" dominantBaseline="central">
          {laid.slice(data.points.length).map((corner, i) => {
            // The number goes outside of the bend: away from the middle of the track before and after it.
            const near = track.reduce((best, p, j) => (Math.hypot(p.x - corner.x, p.y - corner.y) < Math.hypot(track[best].x - corner.x, track[best].y - corner.y) ? j : best), 0)
            const [before, after] = [-9, 9].map((d) => track[(near + d + track.length) % track.length])
            const [ox, oy] = [corner.x - (before.x + after.x) / 2, corner.y - (before.y + after.y) / 2]
            const far = (line / 2 + 14 * scale) / (Math.hypot(ox, oy) || 1)
            return (
              <text key={i} x={corner.x + ox * far} y={corner.y + oy * far}>
                {corners[i].number ?? i + 1}
              </text>
            )
          })}
        </g>
      </svg>
    </div>
  )
}
