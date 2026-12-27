'use client'

import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, ReferenceArea } from 'recharts'
import type { ThrottleBrakeComparisonData, AdvancedPlotSettings } from '@/types/plot-types'
import { useDragZoom } from '@/components/plot-viewport/use-drag-zoom'
import { pairColours } from '@/lib/plots/track-lay'

interface Props {
  data: ThrottleBrakeComparisonData
  height?: number
  advancedSettings?: AdvancedPlotSettings
}

export function ThrottleBrakeComparisonGraph({ data, advancedSettings }: Props) {
  const settings: AdvancedPlotSettings = advancedSettings ?? {
    showGrid: true,
    showLegend: true,
    animateChart: true,
    chartHeight: 700,
    lineThickness: 2,
    showDataLabels: false,
  }

  const totalHeight = settings.chartHeight ?? 700
  const textScale = settings.textScale ?? 1
  const fontSize = Math.round(12 * textScale)

  // Drag across the throttle chart (the primary chart of this pair) to zoom
  // into a track-distance window. The surrounding ChartViewport owns the
  // selected domain so its reset control can clear it; outside a viewport
  // (the offscreen export renderer) this is simply absent and the chart
  // shows its full range.
  const { zoomDomain, dragHandlers, selection } = useDragZoom()

  if (!data?.telemetry?.length) {
    return (
      <div className="flex items-center justify-center h-[400px] text-muted-foreground">
        No throttle &amp; brake comparison data available
      </div>
    )
  }

  const sortedTelemetry = [...data.telemetry].sort((a, b) => a.distance - b.distance)
  const d1Data = sortedTelemetry.filter(p => p.driver === data.driver1)
  const d2Data = sortedTelemetry.filter(p => p.driver === data.driver2)

  const allDistances = Array.from(
    new Set([
      ...d1Data.map(p => Math.round(p.distance * 10) / 10),
      ...d2Data.map(p => Math.round(p.distance * 10) / 10),
    ])
  ).sort((a, b) => a - b)

  const interpolate = (
    arr: { distance: number; throttle: number; brake: number }[],
    dist: number,
    key: 'throttle' | 'brake'
  ): number | null => {
    if (!arr.length) return null
    // Never extrapolate outside the driver's actual data range
    if (dist < arr[0].distance - 1 || dist > arr[arr.length - 1].distance + 1) return null
    const pt = arr.find(p => Math.abs(Math.round(p.distance * 10) / 10 - dist) < 0.1)
    if (pt) return pt[key]
    const before = arr.filter(p => p.distance < dist).pop()
    const after = arr.find(p => p.distance > dist)
    if (before && after) {
      const ratio = (dist - before.distance) / (after.distance - before.distance)
      return before[key] + ratio * (after[key] - before[key])
    }
    return null
  }

  // On or off: the API says it as 0 and 1, or as 0 and 100.
  const hardest = sortedTelemetry.reduce((most, p) => Math.max(most, p.brake), 0)
  const isBraking = (value: number | null) => (value === null ? null : value > hardest / 2 ? 1 : 0)

  const raw = allDistances.map(distance => ({
    distance,
    [`${data.driver1}_throttle`]: interpolate(d1Data, distance, 'throttle'),
    [`${data.driver1}_brake`]: isBraking(interpolate(d1Data, distance, 'brake')),
    [`${data.driver2}_throttle`]: interpolate(d2Data, distance, 'throttle'),
    [`${data.driver2}_brake`]: isBraking(interpolate(d2Data, distance, 'brake')),
  }))

  // Trim leading and trailing entries where both drivers have no data,
  // so the x-axis domain is bounded by actual telemetry.
  let firstValid = 0
  for (let i = 0; i < raw.length; i++) {
    if (raw[i][`${data.driver1}_throttle`] != null || raw[i][`${data.driver2}_throttle`] != null) {
      firstValid = i
      break
    }
  }
  let lastValid = raw.length - 1
  for (let i = raw.length - 1; i >= 0; i--) {
    if (raw[i][`${data.driver1}_throttle`] != null || raw[i][`${data.driver2}_throttle`] != null) {
      lastValid = i
      break
    }
  }
  const chartData = raw.slice(firstValid, lastValid + 1)
  const axisDomain: [number, number] = [
    chartData[0]?.distance ?? 0,
    chartData[chartData.length - 1]?.distance ?? 0,
  ]
  // Dragging over the throttle zooms both, so a lift and the braking after it stay under each other.
  const xDomain: [number | string, number | string] = zoomDomain ?? axisDomain

  const colours = pairColours(data.driver1_color, data.driver2_color)
  const drivers = [data.driver1, data.driver2]
  // The names, then the throttle, then the brake at half its height with the distance under it.
  const legendHeight = settings.showLegend ? Math.round(36 * textScale) : 0
  const axisHeight = Math.round(26 * textScale)
  const room = Math.max(300, totalHeight - legendHeight - axisHeight)
  const throttleHeight = Math.round(room * 0.66)
  const brakeHeight = room - throttleHeight + axisHeight

  const margin = { top: Math.round(10 * textScale), right: Math.round(12 * textScale), left: 0, bottom: 0 }
  const tick = { fontSize, fill: '#a8a49a' }
  const side = { width: Math.round(76 * textScale), tick, tickLine: false, axisLine: false }
  const lines = (what: 'throttle' | 'brake') =>
    drivers.map((driver, i) => (
      <Line
        key={driver}
        type={what === 'throttle' ? 'monotone' : 'stepAfter'}
        dataKey={`${driver}_${what}`}
        name={driver}
        stroke={colours[i]}
        strokeWidth={settings.lineThickness}
        dot={false}
        connectNulls
        isAnimationActive={settings.animateChart}
      />
    ))
  const grid = settings.showGrid ? <CartesianGrid vertical={false} stroke="#f2efe8" strokeOpacity={0.12} /> : null

  return (
    <div style={{ height: totalHeight }}>
      {settings.showLegend ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 * textScale, height: legendHeight, paddingLeft: side.width, fontSize: 15 * textScale }}>
          {drivers.map((driver, i) => (
            <span key={driver} style={{ display: 'flex', alignItems: 'center', gap: 9 * textScale, color: '#f2efe8', fontWeight: 600 }}>
              <span style={{ width: 22 * textScale, height: 4 * textScale, borderRadius: 2 * textScale, background: colours[i] }} />
              {driver}
            </span>
          ))}
        </div>
      ) : null}
      <div style={{ height: throttleHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ ...margin, bottom: Math.round(8 * textScale) }} {...dragHandlers}>
            {grid}
            <XAxis type="number" dataKey="distance" domain={xDomain} allowDataOverflow hide />
            <YAxis {...side} domain={[0, 100]} allowDataOverflow ticks={[0, 50, 100]} tickFormatter={(v) => (v === 100 ? 'Throttle' : v ? '50%' : 'Off')} />
            {lines('throttle')}
            {selection && <ReferenceArea x1={selection.x1} x2={selection.x2} fill="#F9FAFB" fillOpacity={0.12} />}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div style={{ height: brakeHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={margin}>
            {grid}
            <XAxis
              type="number"
              dataKey="distance"
              domain={xDomain}
              allowDataOverflow
              tickCount={8}
              height={axisHeight}
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: '#f2efe8', strokeOpacity: 0.3 }}
              tickFormatter={(v) => `${(v / 1000).toFixed(1)} km`}
            />
            <YAxis {...side} domain={[0, 1]} ticks={[0, 1]} tickFormatter={(v) => (v ? 'Brake' : 'Off')} />
            {lines('brake')}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
