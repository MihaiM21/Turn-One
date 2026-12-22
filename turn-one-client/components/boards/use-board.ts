"use client";

import { useEffect, useMemo, useState } from "react";

import { useShell } from "@/components/shell/shell-context";
import { mergeEntries, pagesFor } from "@/lib/simracing/board-rows";
import {
  classesOf,
  getBoard,
  getCars,
  getTracks,
  type Board,
  type BoardEntry,
  type BoardPeriod,
  type BoardSim,
  type CatalogCar,
  type CatalogTrack,
} from "@/lib/simracing/leaderboards";
import { useSimFilter } from "@/lib/simracing/sim-filter";
import { boardSimForFilter, simMeta } from "@/lib/simracing/sims";

export interface BoardPick {
  sim: BoardSim;
  track: string;
  /** "class:gt3" or the slug of a car. */
  car: string;
  period: BoardPeriod;
}

interface Catalog {
  sim: BoardSim;
  tracks: CatalogTrack[];
  cars: CatalogCar[];
}

export interface BoardData {
  status: "loading" | "ready" | "unreachable";
  pick: BoardPick;
  change: (change: Partial<BoardPick>) => void;
  catalog: Catalog | null;
  board: Board | null;
  entries: BoardEntry[];
  /** Asks for the drivers below the last one shown. Null when they are all there. */
  more: (() => void) | null;
}

const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Which board to look at, and what is on it. It opens on the track you drove last. */
export function useBoard(): BoardData {
  const { sessions } = useShell();
  const { filter } = useSimFilter();
  const last = sessions.all?.[0];
  const [wanted, setWanted] = useState<Partial<BoardPick>>({});
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [answer, setAnswer] = useState<{ key: string; board: Board | null; pages: BoardEntry[][]; isDown: boolean } | null>(null);

  const sim = boardSimForFilter(filter, wanted.sim ?? simMeta(last?.source)?.id ?? "acc");
  const here = catalog?.sim === sim ? catalog : null;
  const classes = classesOf(here?.cars ?? []);
  const track = here?.tracks.find((t) => t.slug === wanted.track) ?? here?.tracks.find((t) => last && plain(t.name) === plain(last.track)) ?? here?.tracks[0];
  const isCarHere = wanted.car && (wanted.car.startsWith("class:") ? classes.includes(wanted.car.slice(6)) : here?.cars.some((c) => c.slug === wanted.car));
  const car = isCarHere ? wanted.car! : classes.length ? `class:${classes[0]}` : (here?.cars[0]?.slug ?? "");
  const period = wanted.period ?? "all";
  const pick = useMemo(() => ({ sim, track: track?.slug ?? "", car, period }), [sim, track?.slug, car, period]);

  // Until the sessions are there it isn't known which sim to open.
  const isWaiting = sessions.all === null;
  useEffect(() => {
    if (isWaiting) return;
    let isGone = false;
    Promise.all([getTracks(sim), getCars(sim)]).then(
      ([tracks, cars]) => !isGone && setCatalog({ sim, tracks, cars }),
      () => !isGone && setAnswer({ key: "", board: null, pages: [], isDown: true }),
    );
    return () => {
      isGone = true;
    };
  }, [sim, isWaiting]);

  const key = JSON.stringify(pick);
  useEffect(() => {
    if (!pick.track || !pick.car) return;
    let isGone = false;
    const ask = (page: number) => {
      const isClass = pick.car.startsWith("class:");
      return getBoard({ sim: pick.sim, track: pick.track, period: pick.period, car: isClass ? null : pick.car, carClass: isClass ? pick.car.slice(6) : null, page });
    };
    const load = async () => {
      const first = await ask(1);
      const others = await Promise.all(pagesFor(first.me).slice(1).map(ask));
      return { key, board: first, pages: [first.entries, ...others.map((b) => b.entries)], isDown: false };
    };
    load().then(
      (loaded) => !isGone && setAnswer(loaded),
      () => !isGone && setAnswer({ key, board: null, pages: [], isDown: true }),
    );
    return () => {
      isGone = true;
    };
  }, [key, pick]);

  const board = answer?.key === key ? answer.board : null;
  const entries = useMemo(() => (board ? mergeEntries(answer!.pages, board.me) : []), [board, answer]);
  const isEmptyCatalog = here !== null && (!here.tracks.length || !here.cars.length);
  // The first rank nobody is shown at.
  const missing = board ? firstMissing(entries, board.total) : null;

  return {
    status: answer?.isDown && (answer.key === key || !here) ? "unreachable" : board || isEmptyCatalog ? "ready" : "loading",
    pick,
    change: (change) => setWanted((old) => ({ ...old, ...change })),
    catalog: here,
    board,
    entries,
    more:
      missing === null
        ? null
        : () => {
            const isClass = pick.car.startsWith("class:");
            getBoard({ sim: pick.sim, track: pick.track, period: pick.period, car: isClass ? null : pick.car, carClass: isClass ? pick.car.slice(6) : null, page: Math.ceil(missing / 50) }).then(
              (page) => setAnswer((old) => (old?.key === key ? { ...old, pages: [...old.pages, page.entries] } : old)),
              () => {
                // The button is still there to try again.
              },
            );
          },
  };
}

function firstMissing(entries: BoardEntry[], total: number): number | null {
  const ranks = new Set(entries.map((e) => e.rank));
  for (let rank = 1; rank <= total; rank++) if (!ranks.has(rank)) return rank;
  return null;
}
