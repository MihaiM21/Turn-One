"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { boardFrom, rowsAround, speedFrom, type OverlayId } from "@/lib/overlays";
import { openOverlay } from "@/lib/simracing/overlay-links";
import { UNITS } from "@/lib/units";

import { BOARD_ROOM, BoardPlate, CockpitPlate, LapPlate, NotePlate } from "./plates";
import { useBoardRows } from "./use-board-rows";
import { useOverlayFeed } from "./use-overlay-feed";

const OFF = "This link was switched off. Make a new one on turnonehub.com.";

/** One overlay, alone on a page with nothing behind it. */
export function Overlay({ id, token }: { id: OverlayId; token: string }) {
  return (
    <>
      {/* Not on the other pages: this one is laid over a game. */}
      <style>{"html,body{background:transparent!important;color-scheme:normal!important;overflow:hidden}"}</style>
      {id === "leaderboard" ? <Board token={token} /> : <Driving id={id} token={token} />}
    </>
  );
}

function Driving({ id, token }: { id: "cockpit" | "lap"; token: string }) {
  const speed = speedFrom(useSearchParams());
  const { state, live, lastMs, bestMs } = useOverlayFeed(token);
  const { now, gapS } = live;
  if (state === "off") return <NotePlate>{OFF}</NotePlate>;
  if (state === "connecting") return <NotePlate>Connecting…</NotePlate>;
  if (state === "waiting") return <NotePlate>Ready. It starts when you’re on track.</NotePlate>;
  // Parked: the picture is the game's again.
  if (state === "parked" || !now) return null;
  return id === "cockpit" ? <CockpitPlate {...now} gapS={gapS} unit={UNITS.speed[speed]} /> : <LapPlate timeS={now.timeS} gapS={gapS} lastMs={lastMs} bestMs={bestMs} />;
}

function Board({ token }: { token: string }): ReactNode {
  const board = boardFrom(useSearchParams());
  const [owner, setOwner] = useState<string | null | undefined>(null);
  useEffect(() => {
    let isGone = false;
    openOverlay(token).then(
      (opened) => !isGone && setOwner(opened ? opened.owner : undefined),
      () => {
        // The board is open to everybody: only the owner's row isn't marked.
      },
    );
    return () => {
      isGone = true;
    };
  }, [token]);
  const found = useBoardRows(board, owner ?? null);
  if (owner === undefined) return <NotePlate>{OFF}</NotePlate>;
  if (!found) return <NotePlate>Loading the board…</NotePlate>;
  return <BoardPlate title={found.title} rows={rowsAround(found.rows, BOARD_ROOM)} />;
}
