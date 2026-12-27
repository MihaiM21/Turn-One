"use client";

import type { LapPart } from "@/lib/lap/view";
import { missing } from "@/lib/lap/words";
import { PALETTE } from "@/lib/palette";
import { gearName } from "@/lib/lap/channels";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { Panel, PanelNote } from "@/components/workbench/panel";
import { useLapStore } from "./use-lap";

/** What the feet did, as a share of the lap. */
export function PedalsPanel({ className }: { className?: string }) {
  const { lap } = useLapStore();
  const { pedals } = lap;
  const lacked = (["throttle", "brake"] as LapPart[]).find((part) => lap.lacks.includes(part));
  if (lacked) {
    return (
      <Panel title={PANEL_NAMES.pedals} className={className}>
        <PanelNote>{missing(lap, lacked)}</PanelNote>
      </Panel>
    );
  }
  const total = pedals.full + pedals.part + pedals.coast + pedals.brake;
  const uses = [
    { name: "Full throttle", seconds: pedals.full, colour: PALETTE.ink },
    { name: "Part throttle", seconds: pedals.part, colour: PALETTE.inkDim },
    { name: "No pedal", seconds: pedals.coast, colour: PALETTE.panelStrong },
    { name: "Braking", seconds: pedals.brake, colour: PALETTE.brake },
  ];
  return (
    <Panel title={PANEL_NAMES.pedals} className={className}>
      <div className="mx-3 mb-3 mt-1 flex h-4 gap-0.5" aria-hidden="true">
        {uses.map((u) => (
          <span key={u.name} style={{ background: u.colour, flex: u.seconds }} />
        ))}
      </div>
      <dl className="px-edge pb-2.5 font-figures">
        {uses.map((u) => (
          <div key={u.name} className="grid h-[1.55em] grid-cols-[12px_minmax(0,1fr)_auto_46px] items-center gap-2 whitespace-nowrap @max-[210px]:grid-cols-[12px_minmax(0,1fr)_auto]">
            <span className="size-2.5" style={{ background: u.colour }} aria-hidden="true" />
            <dt className="truncate">{u.name}</dt>
            <dd className="font-semibold">{u.seconds.toFixed(1)} s</dd>
            <dd className="text-right text-ink-dim @max-[210px]:hidden">{Math.round((u.seconds / total) * 100)} %</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function GearsPanel({ className }: { className?: string }) {
  const { lap } = useLapStore();
  const { gears } = lap;
  if (lap.lacks.includes("gear")) {
    return (
      <Panel title={PANEL_NAMES.gears} className={className}>
        <PanelNote>{missing(lap, "gear")}</PanelNote>
      </Panel>
    );
  }
  const most = Math.max(...gears.map((g) => g.seconds));
  return (
    <Panel title={PANEL_NAMES.gears} className={className}>
      <dl className="px-edge pb-2.5 font-figures">
        {gears.map(({ gear, seconds }) => (
          <div key={gear} className="grid h-[1.55em] grid-cols-[14px_minmax(0,1fr)_50px] items-center gap-2">
            <dt className="font-semibold">{gearName(gear)}</dt>
            <dd aria-hidden="true">
              <span className="block h-[9px] bg-ink-dim" style={{ width: `${(seconds / most) * 100}%` }} />
            </dd>
            <dd className="text-right font-semibold">{seconds.toFixed(1)} s</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
