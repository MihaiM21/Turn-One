import type { ComponentProps } from "react"

import type { DriverRequirement } from "@/lib/plots/types"
import { cn } from "@/lib/utils"

/** One of a few, or several of a few: what is picked turns cream. */
export function Toggle({ isOn, className, ...rest }: { isOn?: boolean } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      className={cn(
        "min-h-11 rounded-md lg:min-h-10 bg-white/10 px-3.5 text-base font-medium text-bone-mid transition-colors enabled:hover:bg-white/20 disabled:opacity-40 aria-pressed:bg-bone aria-pressed:text-background",
        className,
      )}
      {...rest}
    />
  )
}

/** The browser's own list, looking like the boxes of the other public pages. */
export function Picker({
  label,
  value,
  options,
  empty,
  onChange,
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  /** Shown while nothing in the list is picked. */
  empty: string
  onChange: (value: string) => void
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-base font-semibold text-bone">
      {label}
      <select
        value={options.some((o) => o.value === value) ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-[46px] w-full min-w-0 rounded-md bg-panel px-edge text-base font-normal text-white ring-1 ring-inset ring-white/10 focus:outline-2 focus:outline-offset-1 focus:outline-bone"
      >
        {options.some((o) => o.value === value) ? null : (
          <option value="" disabled>
            {empty}
          </option>
        )}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

interface DriverPickerProps {
  requirement: DriverRequirement
  allDrivers: string[]
  driver1: string
  driver2: string
  multiDrivers: string[]
  onDriver1Change: (driver: string) => void
  onDriver2Change: (driver: string) => void
  onMultiDriversChange: (drivers: string[]) => void
}

/** The drivers a chart needs: one, two, or a handful. */
export function DriverPicker({ requirement, allDrivers, driver1, driver2, multiDrivers, onDriver1Change, onDriver2Change, onMultiDriversChange }: DriverPickerProps) {
  if (requirement.kind === "none") return null
  const drivers = allDrivers.map((d) => ({ value: d, label: d }))

  if (requirement.kind !== "multi") {
    const isPair = requirement.kind === "pair"
    return (
      <div className="grid max-w-[28rem] grid-cols-2 gap-4">
        <Picker label={isPair ? "Driver 1" : "Driver"} value={driver1} options={drivers} empty="Select driver" onChange={onDriver1Change} />
        {isPair && <Picker label="Driver 2" value={driver2} options={drivers} empty="Select driver" onChange={onDriver2Change} />}
      </div>
    )
  }

  const { max, optional, emptyMeansAll, emptyHint } = requirement
  const hint = emptyHint ?? (optional && emptyMeansAll ? "Leave empty to include all drivers." : undefined)

  return (
    <fieldset>
      <legend className="mb-2 text-base font-semibold text-bone">
        Drivers ({multiDrivers.length} selected{max != null ? `, max ${max}` : ""})
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {allDrivers.map((driver) => {
          const isOn = multiDrivers.includes(driver)
          return (
            <Toggle
              key={driver}
              isOn={isOn}
              disabled={max != null && !isOn && multiDrivers.length >= max}
              onClick={() => onMultiDriversChange(isOn ? multiDrivers.filter((d) => d !== driver) : [...multiDrivers, driver])}
              className="w-16 px-0"
            >
              {driver}
            </Toggle>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-5 text-base">
        {max == null && (
          <button type="button" onClick={() => onMultiDriversChange([...allDrivers])} className="min-h-8 text-bone underline underline-offset-4 hover:text-white">
            Select all
          </button>
        )}
        <button type="button" onClick={() => onMultiDriversChange([])} className="min-h-8 text-bone underline underline-offset-4 hover:text-white">
          Clear
        </button>
        {hint && <p className="text-bone-dim">{hint}</p>}
      </div>
    </fieldset>
  )
}
