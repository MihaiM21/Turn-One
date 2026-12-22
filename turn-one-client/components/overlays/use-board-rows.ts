"use client";

import { useEffect, useState } from "react";

import { formatLapTime, groupThousands } from "@/lib/lap/format";
import { type BoardRow, type OverlayBoard } from "@/lib/overlays";
import { getLeaderboards } from "@/lib/simracing/api";
import { getBoard } from "@/lib/simracing/leaderboards";

const EVERY_MS = 30_000;
/** As many as the server gives at once: somebody below that isn't found, and the top is shown. */
const ASKED = 100;

interface Rows {
  title: string;
  rows: BoardRow[];
}

/** The part of the board after the track's name. */
const carOf = (car: string, carName: string | null) => (car.startsWith("class:") ? car.slice(6).toUpperCase() : (carName ?? ""));

async function read(board: OverlayBoard | null, owner: string): Promise<Rows> {
  if (!board) {
    const drivers = [...(await getLeaderboards())].sort((a, b) => b.totalDistanceKm - a.totalDistanceKm);
    return { title: "Most kilometres driven", rows: drivers.map((d, i) => ({ rank: i + 1, name: d.username, value: `${groupThousands(d.totalDistanceKm)} km`, isOwner: d.username === owner })) };
  }
  const isClass = board.car.startsWith("class:");
  const answer = await getBoard({ sim: board.sim, track: board.track, period: board.period, car: isClass ? null : board.car, carClass: isClass ? board.car.slice(6) : null, size: ASKED });
  return {
    title: [answer.trackName, carOf(board.car, answer.carName)].filter(Boolean).join(", "),
    rows: answer.entries.map((e) => ({ rank: e.rank, name: e.driver, value: formatLapTime(e.lapTimeMs), isOwner: e.driver === owner })),
  };
}

/** A board that keeps itself up to date. A round that fails leaves the last one on screen. */
export function useBoardRows(board: OverlayBoard | null, owner: string | null): Rows | null {
  const [found, setFound] = useState<Rows | null>(null);
  const key = JSON.stringify(board);
  useEffect(() => {
    let isGone = false;
    const look = () =>
      read(JSON.parse(key) as OverlayBoard | null, owner ?? "").then(
        (rows) => !isGone && setFound(rows),
        () => {},
      );
    void look();
    const timer = setInterval(look, EVERY_MS);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [key, owner]);
  return found;
}
