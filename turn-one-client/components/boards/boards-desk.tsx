"use client";

import { Desk } from "@/components/workbench/desk";
import { BOARDS_LAYOUTS, BOARDS_PANELS, type BoardsPanelId } from "@/lib/workbench/levels";

import { BoardPanel } from "./board-panel";
import { TotalsPanel } from "./totals-panel";
import { useBoard } from "./use-board";
import { YouPanel } from "./you-panel";

const IDS = Object.keys(BOARDS_PANELS) as BoardsPanelId[];

/** Lap times on a track, and where you are among them. */
export function BoardsDesk() {
  const data = useBoard();
  const panel = (id: BoardsPanelId) => ({ node: id === "board" ? <BoardPanel data={data} /> : id === "you" ? <YouPanel data={data} /> : <TotalsPanel /> });
  return <Desk page="boards" ids={IDS} names={BOARDS_PANELS} layouts={BOARDS_LAYOUTS} panel={panel} />;
}
