"use client";

import { None } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useUnits } from "@/hooks/use-units";
import { gearName } from "@/lib/lap/channels";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import type { Four, Live } from "@/lib/live/follow";
import { inUnit, withUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { LIVE_PANELS } from "@/lib/workbench/levels";

import { useLive, useLiveStore } from "./use-live";

function Figure({ name, read, className }: { name: string; read: (live: Live) => string | null; className?: string }) {
  const value = useLive(read);
  if (value === null) return null;
  return (
    <div>
      <dt className="text-ink-dim">{name}</dt>
      <dd className={cn("font-figures text-figure font-semibold leading-tight", className)}>{value}</dd>
    </div>
  );
}

const list = "grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-x-4.5 gap-y-3 px-edge pb-3.5 pt-1";

/** This lap's sectors next to the ones of the lap you are measured against. */
export function ThisLapPanel() {
  const reference = useLiveStore().reference();
  // The sectors as one text: a new one is a new row.
  const done = useLive((l) => l.sectorsS.map((s) => (s === null || s === undefined ? "" : s.toFixed(3))).join());
  const sectors = done ? done.split(",") : [];
  const count = Math.max(3, reference?.sectorsMs.length ?? 0);
  return (
    <Panel title={LIVE_PANELS.lap} className="flex-1">
      <dl className={list}>
        <Figure name="Lap time" read={(l) => (l.now ? formatLapTime(l.now.timeS * 1000, 1) : null)} />
        <Figure name="Lap" read={(l) => (l.now ? String(l.now.lap) : null)} />
        <Figure name="Last lap" read={(l) => (l.lastLap ? formatLapTime(l.lastLap.timeS * 1000, 1) : null)} />
      </dl>
      <table className="w-full border-collapse font-figures [&_td]:h-[var(--row,32px)] [&_td]:border-t [&_td]:border-panel-line [&_td]:pr-edge [&_td]:text-right [&_th]:pr-edge [&_th]:text-right [&_th]:font-medium">
        <thead>
          <tr className="text-note text-ink-dim">
            <th scope="col" className="pl-edge !text-left">
              Sector
            </th>
            <th scope="col">This lap</th>
            {reference ? <th scope="col">Best lap</th> : null}
            {reference ? <th scope="col">Gap</th> : null}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: count }, (_, i) => {
            const mine = sectors[i] ? Number(sectors[i]) : null;
            const best = reference?.sectorsMs[i] ? reference.sectorsMs[i] / 1000 : null;
            const gap = mine !== null && best !== null ? mine - best : null;
            return (
              <tr key={i}>
                <td className="pl-edge !text-left font-semibold">S{i + 1}</td>
                <td>{mine === null ? <None /> : mine.toFixed(3)}</td>
                {reference ? <td className="text-best-text">{best === null ? <None /> : best.toFixed(3)}</td> : null}
                {reference ? <td className={gap === null ? undefined : gap > 0 ? "text-lost" : "text-gained"}>{gap === null ? null : formatSigned(gap, 3)}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
      <InvalidNote />
    </Panel>
  );
}

function InvalidNote() {
  const isOff = useLive((l) => l.now?.isValid === false);
  return isOff ? <p className="px-edge py-2.5 font-semibold text-lost">This lap won’t count: the sim says it isn’t valid.</p> : null;
}

const whole = (value: number | null | undefined, unit = "") => (value === null || value === undefined ? null : `${Math.round(value)}${unit}`);

export function CarPanel() {
  const { speed } = useUnits();
  return (
    <Panel title={LIVE_PANELS.car} className="flex-1">
      <dl className={list}>
        <Figure name="Speed" read={(l) => (l.now ? withUnit(speed, l.now.speed) : null)} />
        <Figure name="Gear" read={(l) => (l.now ? gearName(l.now.gear) : null)} />
        <Figure name="Revs" read={(l) => whole(l.now?.rpm)} />
        <Figure name="Fuel" read={(l) => (l.now?.fuel == null ? null : `${l.now.fuel.toFixed(1)} L`)} />
        <Figure name="Traction control" read={(l) => whole(l.now?.tc)} />
        <Figure name="ABS" read={(l) => whole(l.now?.abs)} />
        <Figure name="Brake bias" read={(l) => (l.now?.brakeBias == null ? null : `${l.now.brakeBias.toFixed(1)} %`)} />
      </dl>
      <WhenNothing />
    </Panel>
  );
}

const WHEELS = ["Front left", "Front right", "Rear left", "Rear right"];
type Row = { name: string; read: (live: Live) => Four | null; write: (v: number) => string };
const rowsIn = ({ temperature, pressure }: ReturnType<typeof useUnits>): Row[] => [
  { name: `Tyres, ${temperature.name}`, read: (l) => l.now?.tyreTemp ?? null, write: (v) => inUnit(temperature, v) },
  { name: `Pressure, ${pressure.name}`, read: (l) => l.now?.tyrePressure ?? null, write: (v) => inUnit(pressure, v) },
  { name: "Wear, %", read: (l) => l.now?.tyreWear ?? null, write: (v) => String(Math.round(v * 100)) },
  { name: `Brakes, ${temperature.name}`, read: (l) => l.now?.brakeTemp ?? null, write: (v) => inUnit(temperature, v) },
];

export function TyresPanel() {
  const all = rowsIn(useUnits());
  const figures = useLive((l) => all.map((r) => r.read(l)?.map(r.write).join(" ") ?? "").join("|")).split("|");
  const rows = all.flatMap((row, i) => (figures[i] ? [{ name: row.name, values: figures[i].split(" ") }] : []));
  return (
    <Panel title={LIVE_PANELS.tyres} className="flex-1">
      {rows.length ? (
        <table className="w-full border-collapse font-figures">
          <thead>
            <tr className="text-note text-ink-dim">
              <td />
              {WHEELS.map((w) => (
                <th key={w} scope="col" className="pb-1 pr-edge text-right font-medium">
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <th scope="row" className="h-[var(--row,32px)] border-t border-panel-line pl-edge text-left font-medium text-ink-dim">
                  {row.name}
                </th>
                {row.values.map((value, i) => (
                  <td key={WHEELS[i]} className="border-t border-panel-line pr-edge text-right font-semibold">
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <WhenNothing isAlways />
      )}
    </Panel>
  );
}

function WhenNothing({ isAlways = false }: { isAlways?: boolean }) {
  const isDriving = useLive((l) => l.now !== null);
  if (isDriving && !isAlways) return null;
  return <PanelNote>{isDriving ? "This sim doesn’t send its tyres and brakes." : "These fill in when you’re on track."}</PanelNote>;
}
