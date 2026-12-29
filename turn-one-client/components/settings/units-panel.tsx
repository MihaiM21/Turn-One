"use client";

import { Panel } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { Setting } from "@/components/workbench/setting";
import { useUnitChoice } from "@/hooks/use-units";
import { chooseUnits, UNITS, type UnitChoice } from "@/lib/units";
import { SETTINGS_PANELS } from "@/lib/workbench/levels";

const ROWS: { what: keyof UnitChoice; name: string }[] = [
  { what: "speed", name: "Speed" },
  { what: "temperature", name: "Tyre and brake temperature" },
  { what: "pressure", name: "Tyre pressure" },
];

export function UnitsPanel() {
  const choice = useUnitChoice();
  return (
    <Panel title={SETTINGS_PANELS.units} className="flex-1">
      {ROWS.map(({ what, name }) => (
        <Setting key={what} name={name}>
          <Select
            hideLabel
            className="w-[104px]"
            label={name}
            value={choice[what] as string}
            options={Object.entries(UNITS[what]).map(([value, unit]) => ({ value, label: unit.name }))}
            onChange={(value) => chooseUnits({ ...choice, [what]: value })}
          />
        </Setting>
      ))}
    </Panel>
  );
}
