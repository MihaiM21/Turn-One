"use client"

import { Choice } from "@/components/workbench/choices"
import { toolClass } from "@/components/workbench/panel"
import { Select } from "@/components/workbench/select"
import type { DriverRequirement } from "@/lib/plots/types"

import { ALL_DRIVERS_VALUE } from "./all-drivers"
import { wideSelect, withCurrent } from "./options"

export { ALL_DRIVERS_VALUE }

type DriverSelectionPanelProps = {
  requirement: DriverRequirement
  allDrivers: string[]
  driver1: string
  driver2: string
  multiDrivers: string[]
  onDriver1Change: (driver: string) => void
  onDriver2Change: (driver: string) => void
  onMultiDriversChange: (drivers: string[]) => void
}

/**
 * Renders the driver picker(s) matching a plot's DriverRequirement.
 * Selection state is owned by the caller: driver1/driver2 for single & pair
 * (driver1 === ALL_DRIVERS_VALUE for the "all" choice of single-optional),
 * multiDrivers for multi.
 */
export function DriverSelectionPanel({
  requirement,
  allDrivers,
  driver1,
  driver2,
  multiDrivers,
  onDriver1Change,
  onDriver2Change,
  onMultiDriversChange,
}: DriverSelectionPanelProps) {
  if (requirement.kind === "none") return null

  const select = (label: string, value: string, onChange: (v: string) => void, all?: string) => {
    const options = allDrivers.map((d) => ({ value: d, label: d }))
    if (all) options.unshift({ value: ALL_DRIVERS_VALUE, label: all })
    return <Select label={label} value={value} options={withCurrent(options, value)} onChange={onChange} className={wideSelect} />
  }

  if (requirement.kind !== "multi") {
    return (
      <div className="flex flex-col gap-1.5 px-edge pb-3">
        {requirement.kind === "pair" ? (
          <>
            {select("Driver 1", driver1, onDriver1Change)}
            {select("Driver 2", driver2, onDriver2Change)}
          </>
        ) : (
          select("Driver", driver1, onDriver1Change, requirement.kind === "single-optional" ? (requirement.allLabel ?? "All drivers") : undefined)
        )}
      </div>
    )
  }

  const { max, optional, emptyMeansAll, emptyHint } = requirement
  const hint = emptyHint ?? (optional && emptyMeansAll ? "Leave empty to include all drivers." : undefined)

  return (
    <div role="group" aria-label="Drivers" className="px-edge pb-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p className="font-medium text-ink-mid">
          Drivers, {multiDrivers.length} picked{max != null ? ` of ${max} at most` : ""}
        </p>
        <div className="flex">
          {max == null ? (
            <button type="button" onClick={() => onMultiDriversChange([...allDrivers])} className={toolClass}>
              All
            </button>
          ) : null}
          <button type="button" onClick={() => onMultiDriversChange([])} className={toolClass}>
            None
          </button>
        </div>
      </div>
      <div className="mt-1 flex flex-wrap gap-1 [&>button:disabled]:opacity-40">
        {allDrivers.map((driver) => {
          const isOn = multiDrivers.includes(driver)
          return max != null && !isOn && multiDrivers.length >= max ? (
            <button key={driver} type="button" disabled className={toolClass}>
              {driver}
            </button>
          ) : (
            <Choice
              key={driver}
              name={driver}
              isOn={isOn}
              onClick={() => onMultiDriversChange(isOn ? multiDrivers.filter((d) => d !== driver) : [...multiDrivers, driver])}
            />
          )
        })}
      </div>
      {hint ? <p className="mt-1.5 leading-snug text-ink-dim">{hint}</p> : null}
    </div>
  )
}
