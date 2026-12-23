"use client";

import { useState } from "react";

import { Choice, Choices } from "@/components/workbench/choices";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useAnswer } from "@/hooks/use-answer";
import { groupThousands } from "@/lib/lap/format";
import { leaderboardService } from "@/lib/gameService";
import { GAMES_PANELS } from "@/lib/workbench/levels";
import type { SimpleLeaderboardEntry } from "@/types/game-types";

const BOARDS = [
  { id: "predictions", name: "Predictions", value: "Right", load: () => leaderboardService.getPredictionsLeaderboard(50) },
  { id: "coins", name: "Coins", value: "Coins", load: () => leaderboardService.getCoinsLeaderboard(50) },
  { id: "level", name: "Level", value: "XP", load: () => leaderboardService.getLevelLeaderboard(50) },
] as const;

export function StandingsPanel() {
  const [boardId, setBoardId] = useState<(typeof BOARDS)[number]["id"]>("predictions");
  const board = BOARDS.find((b) => b.id === boardId) ?? BOARDS[0];
  const entries = useAnswer(board.id, board.load);
  const rows = entries.isStale ? undefined : entries.data;

  const columns: Column<SimpleLeaderboardEntry>[] = [
    { title: "#", cell: (e) => e.rank },
    { title: "Driver", isName: true, cell: (e) => <b className="font-semibold">{e.username}</b>, className: "max-w-[160px] truncate" },
    { title: "Level", cell: (e) => e.level },
    { title: board.value, cell: (e) => groupThousands(e.value) },
  ];

  return (
    <Panel title={GAMES_PANELS.standings} className="flex-1">
      <Choices label="Ranked by">
        {BOARDS.map((b) => (
          <Choice key={b.id} name={b.name} isOn={b.id === boardId} onClick={() => setBoardId(b.id)} />
        ))}
      </Choices>
      {!rows ? (
        <PanelNote>{entries.error ? "The standings didn’t load. Open the page again in a minute." : "Loading the standings…"}</PanelNote>
      ) : rows.length === 0 ? (
        <PanelNote>Nobody is ranked here yet.</PanelNote>
      ) : (
        <DataTable key={board.id} columns={columns} rows={rows} rowKey={(e) => e.userId} />
      )}
    </Panel>
  );
}
