"use client"

import type { ReactNode } from "react"

import { TextField } from "@/components/workbench/field"
import { Setting, Switch } from "@/components/workbench/setting"

export interface ChartSettingsState {
  showGrid: boolean
  showLegend: boolean
  animateChart: boolean
  showDataLabels: boolean
  chartHeight: string
  lineThickness: string
}

export const DEFAULT_CHART_SETTINGS: ChartSettingsState = {
  showGrid: true,
  showLegend: true,
  animateChart: true,
  showDataLabels: false,
  chartHeight: "700",
  lineThickness: "2",
}

type AdvancedSettingsPanelProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: ChartSettingsState
  onChange: (patch: Partial<ChartSettingsState>) => void
  /** Extra note under the appearance inputs (e.g. export auto-tuning). */
  appearanceFootnote?: string
  /** Extra content at the bottom (e.g. quick presets). */
  children?: ReactNode
}

const TOGGLES = [
  { key: "showGrid", name: "Grid lines" },
  { key: "showLegend", name: "Legend" },
  { key: "showDataLabels", name: "Values on the data points" },
  { key: "animateChart", name: "Animation" },
] as const

export function AdvancedSettingsPanel({ open, onOpenChange, settings, onChange, appearanceFootnote, children }: AdvancedSettingsPanelProps) {
  return (
    <div className="border-t border-panel-line">
      <button type="button" aria-expanded={open} onClick={() => onOpenChange(!open)} className="flex h-10 w-full items-center justify-between px-3 text-left font-semibold hover:bg-[#151515] lg:h-9">
        Advanced settings
        <span aria-hidden="true" className="text-ink-dim">{open ? "▴" : "▾"}</span>
      </button>
      {open ? (
        <div className="pb-2">
          {TOGGLES.map(({ key, name }) => (
            <Setting key={key} name={name}>
              <Switch label={name} isOn={settings[key]} onChange={(v) => onChange({ [key]: v })} />
            </Setting>
          ))}
          <div className="grid grid-cols-2 gap-2 border-t border-panel-line px-edge pt-2.5">
            <TextField label="Height, px" type="number" min={400} max={1200} value={settings.chartHeight} onChange={(e) => onChange({ chartHeight: e.target.value })} />
            <TextField label="Line width" type="number" min={1} max={5} value={settings.lineThickness} onChange={(e) => onChange({ lineThickness: e.target.value })} />
          </div>
          {appearanceFootnote ? <p className="px-edge pt-1.5 leading-snug text-ink-dim">{appearanceFootnote}</p> : null}
          {children}
        </div>
      ) : null}
    </div>
  )
}

