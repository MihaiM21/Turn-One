"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useBoard } from "@/components/boards/use-board";
import { useLiveFeed } from "@/components/live/use-live";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Panel } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { useUnitChoice } from "@/hooks/use-units";
import { formatLapTime } from "@/lib/lap/format";
import type { Live } from "@/lib/live/follow";
import { overlayPath, OVERLAYS, rowsAround, type OverlayId } from "@/lib/overlays";
import { classesOf, type BoardPeriod } from "@/lib/simracing/leaderboards";
import { carName } from "@/lib/simracing/names";
import { UNITS } from "@/lib/units";
import { OVERLAYS_PANELS } from "@/lib/workbench/levels";

import { BOARD_ROOM, BoardPlate, CockpitPlate, LapPlate, type CockpitFigures, type LapFigures } from "./plates";
import type { OverlayLinks } from "./use-overlay-links";

/** What the previews show while you aren't driving. */
const EXAMPLE: { cockpit: CockpitFigures; lap: LapFigures } = {
  cockpit: { speed: 187, gear: 4, throttle: 78, brake: 0, gapS: -0.12 },
  lap: { timeS: 84.3, gapS: 0.31, lastMs: 126_405, bestMs: 124_442 },
};

const PERIODS: { value: BoardPeriod; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "month", label: "Last 30 days" },
  { value: "week", label: "Last 7 days" },
];

/** Every overlay as it looks on a stream, with the address OBS needs. */
export function SourcesPanel({ links, isIncluded }: { links: OverlayLinks; isIncluded: boolean }) {
  const { store } = useLiveFeed(() => {});
  const [live, setLive] = useState<Live | null>(null);
  useEffect(() => store.subscribe(() => setLive(store.get())), [store]);
  const units = useUnitChoice();
  const data = useBoard();
  const { pick, change, catalog, board, entries } = data;
  const link = links.picked;

  async function copy(id: OverlayId, width: number, height: number) {
    if (!link) return;
    const url = `${window.location.origin}${overlayPath(link.token, id, { speed: units.speed, board: pick.track && pick.car ? pick : null })}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`Copied. In OBS, add a Browser source, paste it and set ${width} × ${height}.`);
    } catch {
      toast.error("Your browser didn’t let us copy it. Open it instead, and copy the address.");
    }
  }

  const now = live?.now;
  const mine = entries.map((e) => ({ rank: e.rank, name: e.isViewer ? "You" : e.driver, value: formatLapTime(e.lapTimeMs), isOwner: e.isViewer }));
  const preview: Record<OverlayId, ReactNode> = {
    cockpit: <CockpitPlate {...(now ? { ...now, gapS: live.gapS } : EXAMPLE.cockpit)} unit={UNITS.speed[units.speed]} />,
    lap: <LapPlate {...(now ? { ...EXAMPLE.lap, timeS: now.timeS, gapS: live.gapS, lastMs: null, bestMs: null } : EXAMPLE.lap)} />,
    leaderboard: board ? (
      <BoardPlate title={[board.trackName, pick.car.startsWith("class:") ? pick.car.slice(6).toUpperCase() : carName(board.carName)].filter(Boolean).join(", ")} rows={rowsAround(mine, BOARD_ROOM)} />
    ) : null,
  };
  const classes = classesOf(catalog?.cars ?? []);
  const boardChoices = catalog?.tracks.length ? (
    <div className="flex flex-wrap gap-1.5">
      <Select compact hideLabel label="Track" value={pick.track} options={catalog.tracks.map((t) => ({ value: t.slug, label: t.name }))} onChange={(track) => change({ track })} />
      <Select
        compact
        hideLabel
        label="Car or class"
        value={pick.car}
        options={[...classes.map((c) => ({ value: `class:${c}`, label: `All ${c.toUpperCase()}` })), ...catalog.cars.map((c) => ({ value: c.slug, label: carName(c.name) }))]}
        onChange={(car) => change({ car })}
      />
      <Select compact hideLabel label="Period" value={pick.period} options={PERIODS} onChange={(period) => change({ period })} />
    </div>
  ) : null;

  return (
    <Panel title={OVERLAYS_PANELS.sources} className="flex-1">
      <ul>
        {OVERLAYS.map(({ id, name, text, width, height }) => (
          <li key={id} className="grid gap-x-6 gap-y-3 border-t border-panel-line px-edge py-3.5 first:border-t-0 first:pt-1 @[620px]:grid-cols-[minmax(0,1fr)_294px]">
            <div className="flex flex-col items-start gap-2">
              <h4 className="font-semibold text-ink">{name}</h4>
              <p className="-mt-1.5 text-pretty leading-snug text-ink-mid">
                {text}. {width} × {height}.
              </p>
              {id === "leaderboard" ? boardChoices : null}
              {isIncluded && links.all?.length ? (
                <div className="mt-auto flex gap-1.5 pt-1">
                  <button type="button" aria-label={`Copy the ${name} address`} onClick={() => void copy(id, width, height)} className={mainButtonClass}>
                    Copy address
                  </button>
                  <a
                    href={link ? overlayPath(link.token, id, { speed: units.speed, board: pick.track && pick.car ? pick : null }) : undefined}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open the ${name} in a new tab`}
                    className={buttonClass}
                  >
                    Open
                  </a>
                </div>
              ) : null}
            </div>
            {preview[id] ? (
              <div aria-hidden="true" className="w-fit self-start shadow-[0_0_0_1px_#444] [zoom:0.7]">
                {preview[id]}
              </div>
            ) : (
              <p className="text-ink-dim">Nobody is on this board yet.</p>
            )}
          </li>
        ))}
      </ul>
      <p className="border-t border-panel-line px-edge py-3 text-pretty leading-snug text-ink-mid">
        {now ? "The first two show your car right now." : "The first two show made-up figures until you drive."} In OBS the gap is to your best lap since the overlay was opened, and the overlay leaves the picture when you park.
      </p>
    </Panel>
  );
}
