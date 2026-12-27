"use client";

import { useOpenLap } from "@/components/lap/session/use-open-lap";
import { ShownAsSelect, useShownAs } from "@/components/settings/shown-as";
import { mainButtonClass } from "@/components/workbench/button";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import { leadOver, sectorGaps, whereItIs } from "@/lib/simracing/board-rows";
import { cn } from "@/lib/utils";
import { BOARDS_PANELS } from "@/lib/workbench/levels";

import type { BoardData } from "./use-board";

/** Where the time to the driver ahead is, and the way to your lap to look for it. */
export function YouPanel({ data: { board, status } }: { data: BoardData }) {
  const shownAs = useShownAs();
  const { open, isOpening } = useOpenLap();
  const me = board?.me ?? null;
  const ahead = board?.ahead ?? null;
  const gaps = me && ahead ? sectorGaps(me, ahead) : [];
  const widest = Math.max(0.05, ...gaps.map((g) => Math.abs(g ?? 0)));
  const lead = board ? leadOver(board) : null;

  return (
    <Panel title={BOARDS_PANELS.you} className="flex-1" tools={<ShownAsSelect compact choice={shownAs} />}>
      {!board ? (
        <PanelNote>{status === "loading" ? "Loading…" : "Pick a board to see where you stand."}</PanelNote>
      ) : !me ? (
        <PanelNote>You’re not on this board yet. Drive a valid lap here with Turn One Link running, and it puts you on.</PanelNote>
      ) : (
        <>
          <p className="px-edge pb-3 pt-0.5 text-pretty text-[1.07em] leading-snug text-ink-mid">
            {ahead ? (
              <>
                <strong className="font-semibold text-ink">
                  {ahead.driver} is {((me.lapTimeMs - ahead.lapTimeMs) / 1000).toFixed(3)} s ahead.
                </strong>{" "}
                {whereItIs(gaps)}
              </>
            ) : lead !== null ? (
              <strong className="font-semibold text-ink">You lead this board by {lead.toFixed(3)} s.</strong>
            ) : (
              <strong className="font-semibold text-ink">You’re the only one here so far.</strong>
            )}
          </p>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-x-4.5 gap-y-3 px-edge pb-3.5">
            {[
              ["Rank", `${me.rank} of ${Math.max(board.total, me.rank)}`],
              ["Your best", formatLapTime(me.lapTimeMs)],
            ].map(([name, value]) => (
              <div key={name}>
                <dt className="text-ink-dim">{name}</dt>
                <dd className="font-figures text-[1.42em] font-semibold leading-tight">{value}</dd>
              </div>
            ))}
          </dl>
          {gaps.some((g) => g !== null) ? (
            <ul className="px-edge pb-3 font-figures">
              {gaps.map((gap, i) => (
                <li key={i} className="grid h-8 grid-cols-[26px_minmax(0,1fr)_56px] items-center gap-2.5">
                  <b className="font-semibold">S{i + 1}</b>
                  <span aria-hidden="true" className="relative h-2.5">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-[#444]" />
                    {gap === null ? null : (
                      <span className={cn("absolute inset-y-0", gap > 0 ? "bg-lost" : "bg-gained")} style={{ left: `${gap > 0 ? 50 : 50 - (Math.abs(gap) / widest) * 50}%`, width: `${(Math.abs(gap) / widest) * 50}%` }} />
                    )}
                  </span>
                  <span className={cn("text-right font-semibold", gap === null ? "text-ink-dim" : gap > 0 ? "text-lost" : "text-gained")}>{gap === null ? "–" : formatSigned(gap, 3)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="px-edge pb-3.5">
            <button type="button" disabled={isOpening} onClick={() => void open(me.lapId)} className={mainButtonClass}>
              {isOpening ? "Opening…" : "Open your lap"}
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}
