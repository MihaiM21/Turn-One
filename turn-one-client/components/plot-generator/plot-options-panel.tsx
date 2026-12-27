"use client"

import { Choice } from "@/components/workbench/choices"
import { TextField } from "@/components/workbench/field"
import { Select } from "@/components/workbench/select"
import { Setting, Switch } from "@/components/workbench/setting"
import type { PlotOptionDef, YearRangeValue } from "@/lib/plots/types"

import { wideSelect } from "./options"

const YEARS = Array.from({ length: 13 }, (_, i) => String(2018 + i))
const YEAR_OPTIONS = YEARS.map((y) => ({ value: y, label: y }))
const FIRST_SPAN = { mode: "span" as const, start: "2022", end: "2025" }

type PlotOptionsPanelProps = {
  options: PlotOptionDef[]
  values: Record<string, unknown>
  onChange: (id: string, value: unknown) => void
}

function YearRangeOption({ opt, value, onChange }: { opt: PlotOptionDef; value: YearRangeValue; onChange: (value: YearRangeValue) => void }) {
  const span = value.mode === "span" ? value : FIRST_SPAN
  const list = value.mode === "list" ? value : { mode: "list" as const, years: [] }

  return (
    <div role="group" aria-label={opt.label} className="px-edge pb-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p className="font-medium text-ink-mid">{opt.label}</p>
        <div className="flex gap-1">
          <Choice name="From and to" isOn={value.mode === "span"} onClick={() => onChange(span)} />
          <Choice name="Pick years" isOn={value.mode === "list"} onClick={() => onChange(list)} />
        </div>
      </div>
      {value.mode === "span" ? (
        <div className="mt-1.5 flex flex-col gap-1.5">
          <Select label="From" value={span.start} options={YEAR_OPTIONS} onChange={(start) => onChange({ ...span, start })} className={wideSelect} />
          <Select label="To" value={span.end} options={YEAR_OPTIONS} onChange={(end) => onChange({ ...span, end })} className={wideSelect} />
        </div>
      ) : (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {YEARS.map((year) => {
            const isOn = list.years.includes(year)
            return (
              <Choice key={year} name={year} isOn={isOn} onClick={() => onChange({ ...list, years: isOn ? list.years.filter((y) => y !== year) : [...list.years, year] })} />
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Renders a plot's PlotOptionDefs generically; values are owned by the caller. */
export function PlotOptionsPanel({ options, values, onChange }: PlotOptionsPanelProps) {
  return options.map((opt) => {
    const value = values[opt.id] ?? opt.defaultValue

    if (opt.type === "select") {
      return (
        <div key={opt.id} className="px-edge pb-3">
          <Select label={opt.label} value={String(value)} options={opt.choices ?? []} onChange={(v) => onChange(opt.id, v)} className={wideSelect} />
          {opt.help ? <p className="mt-1 leading-snug text-ink-dim">{opt.help}</p> : null}
        </div>
      )
    }
    if (opt.type === "toggle") {
      return (
        <Setting key={opt.id} name={opt.label} text={opt.help}>
          <Switch label={opt.label} isOn={Boolean(value)} onChange={(v) => onChange(opt.id, v)} />
        </Setting>
      )
    }
    if (opt.type === "number") {
      return (
        <TextField key={opt.id} label={opt.label} note={opt.help} type="number" min={opt.min} max={opt.max} value={String(value)} onChange={(e) => onChange(opt.id, e.target.value)} className="px-edge pb-3" />
      )
    }
    return <YearRangeOption key={opt.id} opt={opt} value={(value as YearRangeValue) ?? FIRST_SPAN} onChange={(v) => onChange(opt.id, v)} />
  })
}
