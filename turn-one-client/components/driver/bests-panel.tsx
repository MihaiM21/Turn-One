"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { useOpenLap } from "@/components/lap/session/use-open-lap";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import { SimApiError } from "@/lib/simracing/api";
import { againstMine, inBoards } from "@/lib/simracing/bests";
import { getPersonalBests, type PersonalBest } from "@/lib/simracing/leaderboards";
import { carName } from "@/lib/simracing/names";
import { useSimFilter } from "@/lib/simracing/sim-filter";
import { matchesSimFilter, simLabel } from "@/lib/simracing/sims";
import { DRIVER_PANELS } from "@/lib/workbench/levels";

type Answer = { bests: PersonalBest[]; mine: PersonalBest[] } | "nobody" | "unreachable";

/** The quickest valid lap of a driver on every track, in every car, and where it stands. */
export function BestsPanel({ username, isMe }: { username: string; isMe: boolean }) {
  const { user } = useAuth();
  const { filter } = useSimFilter();
  const { open, isOpening } = useOpenLap();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const me = user?.username;

  useEffect(() => {
    let isGone = false;
    const others = !isMe && me ? getPersonalBests(me).catch(() => []) : [];
    Promise.all([getPersonalBests(username), others]).then(
      ([bests, mine]) => !isGone && setAnswer({ bests, mine }),
      (error) => !isGone && setAnswer(error instanceof SimApiError && error.status === 404 ? "nobody" : "unreachable"),
    );
    return () => {
      isGone = true;
    };
  }, [username, isMe, me]);

  const note = (text: string) => (
    <Panel title={DRIVER_PANELS.bests} className="flex-1">
      <PanelNote>{text}</PanelNote>
    </Panel>
  );
  if (answer === null) return note("Loading the laps…");
  if (answer === "nobody") return note("No driver has this name.");
  if (answer === "unreachable") return note("The laps didn’t load. Open the page again in a minute.");
  if (!answer.bests.length) {
    return note(isMe ? "Your best lap on each track shows up here. Drive a valid one with Turn One Link running, and it puts itself on." : `${username} has no laps on the boards, or keeps them private.`);
  }
  const shown = answer.bests.filter((b) => matchesSimFilter(b.source, filter));
  if (!shown.length) return note("Nothing in this sim yet.");

  const gaps = againstMine(shown, answer.mine);
  const columns: Column<PersonalBest>[] = [
    { title: "Track", isName: true, value: (b) => b.trackName, cell: (b) => <b className="font-semibold">{b.trackName}</b> },
    { title: "Best lap", isLowFirst: true, value: (b) => b.lapTimeMs, cell: (b) => <b className="font-semibold">{formatLapTime(b.lapTimeMs)}</b> },
    { title: "Rank", isLowFirst: true, value: (b) => b.rank || null, cell: (b) => (b.rank ? `${b.rank} of ${Math.max(b.rank, b.total)}` : <None />) },
    isMe
      ? {
          title: "To the next",
          isLowFirst: true,
          value: (b) => b.aheadByMs ?? null,
          cell: (b) => (b.aheadByMs ? <span title={b.aheadDriver ?? undefined}>{(b.aheadByMs / 1000).toFixed(3)} s</span> : b.rank === 1 ? <span className="text-gained">You lead</span> : <None />),
          className: "hidden @[430px]:table-cell",
        }
      : {
          title: "You",
          isLowFirst: true,
          value: (b) => gaps.get(b.lapId) ?? null,
          cell: (b) => {
            const gap = gaps.get(b.lapId);
            return gap === undefined ? <None /> : <span className={gap > 0 ? "text-lost" : "text-gained"}>{formatSigned(gap, 3)}</span>;
          },
        },
    { title: "Car", isName: true, value: (b) => carName(b.carName), cell: (b) => carName(b.carName) || <None />, className: "hidden max-w-[230px] truncate pl-3 @[560px]:table-cell" },
    { title: "Sim", isName: true, value: (b) => simLabel(b.source), cell: (b) => simLabel(b.source), className: "hidden @[700px]:table-cell" },
  ];
  return (
    <Panel title={DRIVER_PANELS.bests} className="flex-1">
      <p className="px-edge pb-3 pt-0.5 text-[1.07em] leading-snug text-ink-mid">
        <strong className="font-semibold text-ink">{inBoards(shown)}</strong> {isMe ? "Open a row to read that lap." : gaps.size ? "“You” is your own best there, next to this one." : null}
      </p>
      <DataTable
        columns={columns}
        rows={shown}
        rowKey={(b) => b.lapId}
        sort={{ by: "Track", descending: false }}
        onPick={isMe ? (b) => !isOpening && void open(b.lapId) : undefined}
        pickLabel={(b) => `Open your lap at ${b.trackName}, ${formatLapTime(b.lapTimeMs)}`}
      />
    </Panel>
  );
}
