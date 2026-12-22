"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { lapHref } from "@/components/lap/session/hrefs";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import { getLapTelemetry } from "@/lib/simracing/api";
import { leadOver, sectorGaps, whereItIs } from "@/lib/simracing/board-rows";
import { getMyVisibility, setMyVisibility, type LeaderboardVisibility } from "@/lib/simracing/leaderboards";
import { cn } from "@/lib/utils";
import { BOARDS_PANELS } from "@/lib/workbench/levels";

import type { BoardData } from "./use-board";

const SHOWN_AS: { value: LeaderboardVisibility; label: string }[] = [
  { value: "public", label: "My name" },
  { value: "anonymous", label: "Anonymous" },
  { value: "hidden", label: "Not at all" },
];

/** Where the time to the driver ahead is, and the way to your lap to look for it. */
export function YouPanel({ data: { board, status } }: { data: BoardData }) {
  const router = useRouter();
  const [isOpening, setOpening] = useState(false);
  const me = board?.me ?? null;
  const ahead = board?.ahead ?? null;
  const gaps = me && ahead ? sectorGaps(me, ahead) : [];
  const widest = Math.max(0.05, ...gaps.map((g) => Math.abs(g ?? 0)));
  const lead = board ? leadOver(board) : null;

  /** A board knows the lap, and the page of a lap needs its session too. */
  async function open(lapId: string) {
    setOpening(true);
    try {
      const { sessionId, lapNumber } = await getLapTelemetry(lapId, { step: 10, channels: ["speed"] });
      router.push(lapHref(sessionId, { lap: lapNumber, ref: null }));
    } catch {
      setOpening(false);
      toast.error("Your lap didn’t open. Try again.");
    }
  }

  return (
    <Panel title={BOARDS_PANELS.you} className="flex-1" tools={<ShownAs />}>
      {!board ? (
        <PanelNote>{status === "loading" ? "Loading…" : "Pick a board to see where you stand."}</PanelNote>
      ) : !me ? (
        <PanelNote>You’re not on this board yet. Drive a valid lap here with Turn One Link running, and it puts you on.</PanelNote>
      ) : (
        <>
          <p className="px-3 pb-3 pt-0.5 text-pretty text-[1.07em] leading-snug text-ink-mid">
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
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-x-4.5 gap-y-3 px-3 pb-3.5">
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
            <ul className="px-3 pb-3 font-figures">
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
          <div className="px-3 pb-3.5">
            <button type="button" disabled={isOpening} onClick={() => void open(me.lapId)} className="flex h-10 items-center rounded-[3px] bg-ink px-3 text-sm font-semibold text-black transition-colors hover:bg-white disabled:opacity-60 lg:h-[30px]">
              {isOpening ? "Opening…" : "Open your lap"}
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}

/** Whether others see your name on the boards. */
function ShownAs() {
  const [mode, setMode] = useState<LeaderboardVisibility | null>(null);
  useEffect(() => {
    let isGone = false;
    getMyVisibility().then(
      (answer) => !isGone && setMode(answer.mode),
      () => {
        // Without an answer there is nothing to change.
      },
    );
    return () => {
      isGone = true;
    };
  }, []);
  if (!mode) return null;
  return (
    <Select
      compact
      label="Show me as"
      value={mode}
      options={SHOWN_AS}
      onChange={(next) => {
        setMode(next);
        setMyVisibility(next).then(
          () => toast.success(next === "hidden" ? "You’re off the boards now. You still see your own rank." : "Saved."),
          () => {
            setMode(mode);
            toast.error("That wasn’t saved. Try again.");
          },
        );
      }}
    />
  );
}
