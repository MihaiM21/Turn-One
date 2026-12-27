"use client";

import { format } from "date-fns";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { None } from "@/components/workbench/data-table";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { useLevel } from "@/hooks/use-level";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import { inShort, isAfterGap } from "@/lib/simracing/board-rows";
import { BOARD_SIMS, classesOf, type BoardEntry, type BoardPeriod } from "@/lib/simracing/leaderboards";
import { carName } from "@/lib/simracing/names";
import { useSimFilter } from "@/lib/simracing/sim-filter";
import { boardSimForFilter } from "@/lib/simracing/sims";
import { cn } from "@/lib/utils";
import { BOARDS_PANELS } from "@/lib/workbench/levels";

import type { BoardData } from "./use-board";

const PERIODS: { value: BoardPeriod; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "month", label: "Last 30 days" },
  { value: "week", label: "Last 7 days" },
];

const cell = "h-[var(--row,32px)] whitespace-nowrap border-t border-panel-line pr-2.5 first:pl-edge last:pr-edge";
const head = "sticky top-0 z-1 bg-background pb-1.5 pr-2.5 text-right align-bottom text-note font-medium leading-tight text-ink-dim first:pl-edge first:text-left last:pr-edge";

/** Drivers who chose not to be named have no page to go to. */
const isNamed = (entry: BoardEntry) => !entry.driver.startsWith("Anonymous driver");

/** The best valid lap of every driver on a track, in a car or a class. */
export function BoardPanel({ data }: { data: BoardData }) {
  const { status, pick, change, catalog, board, entries, more } = data;
  const { filter } = useSimFilter();
  const level = useLevel();
  const isShort = level === "new";
  const rows = isShort ? inShort(entries) : entries;
  const me = board?.me ?? null;
  const classes = classesOf(catalog?.cars ?? []);
  const sectors = level === "advanced" || level === "expert" ? Math.max(0, ...rows.map((e) => e.sectorsMs.length)) : 0;
  // Only the sims the filter in the bar lets through.
  const sims = BOARD_SIMS.filter((s) => boardSimForFilter(filter, s.value) === s.value);

  const choices = (
    <>
      {sims.length > 1 ? <Select compact hideLabel label="Sim" value={pick.sim} options={sims} onChange={(sim) => change({ sim, track: undefined, car: undefined })} /> : null}
      {catalog?.tracks.length ? (
        <Select compact hideLabel label="Track" value={pick.track} options={catalog.tracks.map((t) => ({ value: t.slug, label: t.name }))} onChange={(track) => change({ track })} />
      ) : null}
      {catalog?.cars.length ? (
        <Select
          compact
          hideLabel
          label="Car or class"
          value={pick.car}
          options={[...classes.map((c) => ({ value: `class:${c}`, label: `All ${c.toUpperCase()}` })), ...catalog.cars.map((c) => ({ value: c.slug, label: carName(c.name) }))]}
          onChange={(car) => change({ car })}
        />
      ) : null}
      <Select compact hideLabel label="Period" value={pick.period} options={PERIODS} onChange={(period) => change({ period })} />
    </>
  );

  let body: ReactNode;
  if (status === "loading") body = <PanelNote>Loading the board…</PanelNote>;
  else if (status === "unreachable") body = <PanelNote>The board didn’t load. Open the page again in a minute.</PanelNote>;
  else if (!catalog?.tracks.length) body = <PanelNote>Nobody has driven a lap in this sim yet.</PanelNote>;
  else if (!rows.length) body = <PanelNote>Nobody is on this board yet. A valid lap from start to finish puts you on it by itself.</PanelNote>;
  else {
    const columns = 5 + sectors + (isShort ? 0 : 1);
    body = (
      <>
        <table className="w-full border-collapse font-figures">
          <thead>
            <tr>
              <th scope="col" className={cn(head, "w-[3.4em]")}>
                Rank
              </th>
              <th scope="col" className={cn(head, "text-left")}>
                Driver
              </th>
              <th scope="col" className={head}>
                Best lap
              </th>
              {Array.from({ length: sectors }, (_, i) => (
                <th key={i} scope="col" className={cn(head, "hidden @[620px]:table-cell")}>
                  S{i + 1}
                </th>
              ))}
              <th scope="col" className={head}>
                {me ? "To you" : "To first"}
              </th>
              {isShort ? null : (
                <th scope="col" className={cn(head, "hidden @[480px]:table-cell")}>
                  Set on
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((entry, i) => (
              <Fragment key={entry.lapId}>
                {isAfterGap(entry, rows[i - 1]) ? (
                  <tr aria-hidden="true">
                    <td colSpan={columns} className="h-[1.3em] border-t border-panel-line pl-edge leading-none text-ink-dim">
                      …
                    </td>
                  </tr>
                ) : null}
                <tr className={entry.isViewer ? "bg-panel-raised" : undefined} aria-current={entry.isViewer || undefined}>
                  <td className={cn(cell, "font-semibold")}>{entry.rank}</td>
                  <td className={cn(cell, "max-w-[200px] truncate text-left")}>
                    {entry.isViewer ? (
                      <b className="font-semibold">You</b>
                    ) : isNamed(entry) ? (
                      <Link href={`/simracing/drivers/${encodeURIComponent(entry.driver)}`} className="font-semibold hover:text-white hover:underline hover:underline-offset-2">
                        {entry.driver}
                      </Link>
                    ) : (
                      <span className="text-ink-dim">{entry.driver}</span>
                    )}
                  </td>
                  <td className={cn(cell, "text-right font-semibold", entry.rank === 1 && "text-best-text")}>{formatLapTime(entry.lapTimeMs)}</td>
                  {Array.from({ length: sectors }, (_, s) => (
                    <td key={s} className={cn(cell, "hidden text-right @[620px]:table-cell")}>
                      {entry.sectorsMs[s] ? (entry.sectorsMs[s]! / 1000).toFixed(3) : <None />}
                    </td>
                  ))}
                  <td className={cn(cell, "text-right")}>{entry.isViewer || (!me && entry.rank === 1) ? <None /> : formatSigned((entry.lapTimeMs - (me?.lapTimeMs ?? rows[0].lapTimeMs)) / 1000, 3)}</td>
                  {isShort ? null : <td className={cn(cell, "hidden text-right @[480px]:table-cell")}>{format(new Date(entry.setAt), "d MMM yyyy")}</td>}
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
        <div className="flex items-center gap-3 border-t border-panel-line px-edge py-2 text-fine text-ink-dim">
          <span>
            {board!.total} {board!.total === 1 ? "driver" : "drivers"}
          </span>
          {more && !isShort ? (
            <button type="button" onClick={more} className={cn(toolClass, "bg-panel-raised text-ink")}>
              Show more
            </button>
          ) : null}
        </div>
      </>
    );
  }
  return (
    <Panel title={BOARDS_PANELS.board} className="flex-1" tools={<div className="hidden gap-1 @[560px]:flex">{choices}</div>}>
      {/* A narrow panel has no room for them next to its name. */}
      <div className="flex flex-wrap gap-1 px-edge pb-2.5 @[560px]:hidden">{choices}</div>
      {body}
    </Panel>
  );
}
