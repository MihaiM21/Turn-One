"use client";

import Link from "next/link";

import { Sketch } from "@/components/generator/sketch";
import { linkClass } from "@/components/workbench/button";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import type { LatestSession, Standing } from "@/lib/f1/latest";
import { PLOT_BY_KEY } from "@/lib/plots/catalog";
import { cn } from "@/lib/utils";
import { F1_PANELS } from "@/lib/workbench/levels";

type Latest = LatestSession | null | undefined;

const Missing = ({ latest }: { latest: Latest }) => (
  <PanelNote>{latest === undefined ? "Reading the last session…" : "The last session can’t be read right now. Open the page again in a minute."}</PanelNote>
);

/** A team's colour, as the stripe in front of a name on a timing screen. */
const Stripe = ({ color }: { color?: string }) => <span aria-hidden="true" className="h-[1.1em] w-[3px] flex-none" style={{ background: color ?? "var(--panel-strong)" }} />;

/** Places won or lost since the start. */
function Moved({ from, to }: { from: number | null; to: number }) {
  const by = from === null ? 0 : from - to;
  if (!by) return <span className="text-ink-dim">–</span>;
  return (
    <span className={by > 0 ? "text-gained" : "text-lost"} aria-label={`${Math.abs(by)} ${by > 0 ? "up" : "down"}`}>
      {by > 0 ? "▲" : "▼"} {Math.abs(by)}
    </span>
  );
}

/** The order at the flag, or of a qualifying. */
export function ResultPanel({ latest, isShort = false }: { latest: Latest; isShort?: boolean }) {
  const isRace = !!latest?.finish.length;
  return (
    <Panel
      title={latest ? `${latest.event}, ${latest.session.toLowerCase()}` : F1_PANELS.result}
      className="flex-1"
      tools={
        latest ? (
          <Link href={isShort ? "/latest" : latest.href} className={toolClass}>
            {isShort ? "More" : "Full session"}
          </Link>
        ) : null
      }
    >
      {latest ? (
        <ol className="font-figures">
          {(isRace ? latest.finish : latest.best).slice(0, isShort ? 10 : undefined).map((row, i) => {
            const code = "code" in row ? row.code : row.Driver;
            return (
              <li key={code} className="grid h-[var(--row,32px)] grid-cols-[1.6em_minmax(0,1fr)_auto] items-center gap-x-2.5 border-t border-panel-line px-edge">
                <span className={cn("text-right", i < 3 ? "font-semibold text-ink" : "text-ink-dim")}>{i + 1}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <Stripe color={"color" in row ? row.color : row.Color} />
                  <span className="truncate font-semibold">{row.name}</span>
                </span>
                {"code" in row ? <Moved from={row.start} to={row.position} /> : <span className={i ? "text-ink-mid" : "font-semibold text-best-text"}>{i ? `+${row.LapTimeDelta.toFixed(3)}` : row.LapTime}</span>}
              </li>
            );
          })}
        </ol>
      ) : (
        <Missing latest={latest} />
      )}
    </Panel>
  );
}

/** Who had the best lap. In a race it says who was quick, not who won. */
export function BestLapsPanel({ latest }: { latest: Latest }) {
  return (
    <Panel title={F1_PANELS.best} className="flex-1">
      {latest ? (
        <ol className="font-figures">
          {latest.best.map((r, i) => (
            <li key={r.Driver} className="flex h-[var(--row,32px)] items-center gap-2 border-t border-panel-line px-edge">
              <Stripe color={r.Color} />
              <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
              <span className={i ? "text-ink-mid" : "font-semibold text-best-text"}>{i ? `+${r.LapTimeDelta.toFixed(3)}` : r.LapTime}</span>
            </li>
          ))}
        </ol>
      ) : (
        <Missing latest={latest} />
      )}
    </Panel>
  );
}

/** Bars from a little under the lowest one: the differences are what there is to see. */
export function SpeedsPanel({ latest }: { latest: Latest }) {
  const speeds = latest?.topSpeeds.map((t) => t.speed) ?? [];
  const [low, high] = [Math.min(...speeds) - 6, Math.max(...speeds)];
  return (
    <Panel
      title={F1_PANELS.speeds}
      className="flex-1"
      tools={
        <Link href="/generator?plot=topspeeds" className={toolClass}>
          Open the plot
        </Link>
      }
    >
      {latest && speeds.length ? (
        <ul className="flex h-full flex-col justify-between gap-1 px-edge pb-edge font-figures">
          {latest.topSpeeds.map((t) => (
            <li key={t.team} className="grid min-h-5 flex-1 grid-cols-[7.4em_minmax(0,1fr)_2.4em] items-center gap-2.5">
              <span className="truncate text-ink-mid">{t.team}</span>
              <span className="h-[58%] max-h-5 min-h-2 rounded-chip" style={{ width: `${((t.speed - low) / (high - low)) * 100}%`, background: t.color }} />
              <span className="text-right font-semibold">{Math.round(t.speed)}</span>
            </li>
          ))}
        </ul>
      ) : latest ? (
        <PanelNote>No speeds for this session.</PanelNote>
      ) : (
        <Missing latest={latest} />
      )}
    </Panel>
  );
}

export function StandingsPanel({ latest, of }: { latest: Latest; of: "drivers" | "teams" }) {
  const rows: Standing[] = latest?.[of] ?? [];
  const most = Math.max(1, ...rows.map((r) => r.points));
  return (
    <Panel title={F1_PANELS[of]} className="flex-1">
      {rows.length ? (
        <ol className="font-figures">
          {rows.map((r) => (
            <li key={r.name} className="relative grid h-[var(--row,32px)] grid-cols-[1.6em_minmax(0,1fr)_auto] items-center gap-x-2.5 border-t border-panel-line px-edge">
              {/* How far behind, without reading the numbers. */}
              <span aria-hidden="true" className="absolute inset-y-0 left-0 opacity-15" style={{ width: `${(r.points / most) * 100}%`, background: r.color }} />
              <span className="relative text-right text-ink-dim">{r.position}</span>
              <span className="relative flex min-w-0 items-center gap-2">
                <Stripe color={r.color} />
                <span className="truncate font-semibold">{r.name}</span>
                {r.team ? <span className="hidden truncate text-ink-dim @[420px]:inline">{r.team}</span> : null}
              </span>
              <span className="relative font-semibold">{r.points}</span>
            </li>
          ))}
        </ol>
      ) : latest ? (
        <PanelNote>The standings didn’t come through. They are back on the next visit.</PanelNote>
      ) : (
        <Missing latest={latest} />
      )}
    </Panel>
  );
}

/** Worth making first, one of each kind. */
const TRY = ["track_comparison", "tyre_stint", "lap_distribution", "throttle_brake", "position_changes", "race_pace_heatmap"];

/** The way into the generator, by the shape of what comes out. */
export function PlotsPanel() {
  return (
    <Panel
      title={F1_PANELS.plots}
      className="flex-1"
      tools={
        <Link href="/generator" className={toolClass}>
          All {PLOT_BY_KEY.size}
        </Link>
      }
    >
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-2 px-edge pb-edge pt-0.5">
        {TRY.map((key) => (
          <li key={key}>
            <Link href={`/generator?plot=${key}`} className="press group/plot block rounded-card bg-panel p-1.5 hover:bg-panel-raised">
              <span className="block rounded-key bg-background">
                <Sketch plot={key} className="block w-full opacity-80 transition-opacity group-hover/plot:opacity-100" />
              </span>
              <span className="block truncate px-1 pb-0.5 pt-1.5 text-fine font-medium text-ink-mid group-hover/plot:text-ink">{PLOT_BY_KEY.get(key)?.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="px-edge pb-edge leading-snug text-ink-dim">
        Any race since 2025. New to this?{" "}
        <Link href="/explore" className={linkClass}>
          F1 data, explained
        </Link>
      </p>
    </Panel>
  );
}
