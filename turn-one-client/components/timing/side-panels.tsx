"use client";

import { format } from "date-fns";

import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useUnits } from "@/hooks/use-units";
import type { MappedF1Data } from "@/lib/f1DataMapper";
import { withUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { TIMING_PANELS } from "@/lib/workbench/levels";

/** The feed's recordings are files beside its timing. */
const RECORDINGS = "https://livetiming.formula1.com/static/";

export function WeatherPanel({ weather }: { weather: MappedF1Data["weather"] }) {
  const { temperature, speed } = useUnits();
  return (
    <Panel title={TIMING_PANELS.weather} className="flex-1">
      {weather ? (
        <>
          <Figures
            figures={[
              { name: "Air", value: withUnit(temperature, weather.temperature) },
              { name: "Track", value: withUnit(temperature, weather.trackTemp) },
              { name: "Humidity", value: `${weather.humidity}%` },
              // The feed gives metres a second.
              { name: "Wind", value: withUnit(speed, weather.windSpeed * 3.6) },
            ]}
          />
          <PanelNote>{weather.rainfall ? "Rain on the track." : "No rain."}</PanelNote>
        </>
      ) : (
        <PanelNote>No weather yet.</PanelNote>
      )}
    </Panel>
  );
}

export function ControlPanel({ messages = [] }: { messages: MappedF1Data["raceControlMessages"] }) {
  return (
    <Panel title={TIMING_PANELS.control} className="flex-1">
      {messages.length ? (
        <ul>
          {messages.map((m, i) => (
            <li key={i} className="border-t border-panel-line px-edge py-1.5 first:border-t-0 first:pt-0.5">
              <p className="flex justify-between gap-3 text-ink-dim">
                <span className={cn(m.severity === "critical" && "text-lost")}>
                  {m.category}
                  {m.flag ? `, ${m.flag.toLowerCase()} flag` : ""}
                </span>
                <span className="flex-none font-figures">{m.timestamp}</span>
              </p>
              <p className="leading-snug">{m.message}</p>
            </li>
          ))}
        </ul>
      ) : (
        <PanelNote>No messages yet.</PanelNote>
      )}
    </Panel>
  );
}

interface RadioPanelProps {
  radio: MappedF1Data["teamRadio"];
  drivers: MappedF1Data["positions"];
  /** Where this session's files are. */
  path?: string;
}

export function RadioPanel({ radio = [], drivers = [], path }: RadioPanelProps) {
  return (
    <Panel title={TIMING_PANELS.radio} className="flex-1">
      {radio.length ? (
        <ul>
          {radio.map((r) => {
            const driver = drivers.find((d) => d.driverNumber === r.driverNumber);
            const name = driver?.driverName ?? `Car ${r.driverNumber}`;
            const at = new Date(r.timestamp);
            return (
              <li key={r.path} className="border-t border-panel-line px-edge py-1.5 first:border-t-0 first:pt-0.5">
                <p className="flex justify-between gap-3">
                  <span>
                    <b className="font-semibold">{name}</b> {driver ? <span className="text-ink-dim">{driver.team}</span> : null}
                  </span>
                  <span className="flex-none font-figures text-ink-dim">{Number.isNaN(at.getTime()) ? r.timestamp : format(at, "HH:mm:ss")}</span>
                </p>
                <audio controls preload="none" aria-label={`Radio of ${name}`} src={`${RECORDINGS}${path}${r.path}`} className="mt-1 h-8 w-full" />
              </li>
            );
          })}
        </ul>
      ) : (
        <PanelNote>No radio yet.</PanelNote>
      )}
    </Panel>
  );
}
