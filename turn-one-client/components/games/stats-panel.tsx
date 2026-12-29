import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import { groupThousands } from "@/lib/lap/format";
import { GAMES_PANELS } from "@/lib/workbench/levels";
import type { UserStats } from "@/types/game-types";

export function StatsPanel({ stats }: { stats: ReturnType<typeof useAnswer<UserStats>> }) {
  const s = stats.data;
  return (
    <Panel title={GAMES_PANELS.stats} className="flex-1">
      {!s ? (
        <PanelNote>{stats.error ? "Your numbers didn’t load. Open the page again in a minute." : "Loading your numbers…"}</PanelNote>
      ) : (
        <Figures
          figures={[
            { name: "Rank", value: s.globalRank ? `#${groupThousands(s.globalRank)}` : "–" },
            { name: "Level", value: s.level, note: `${groupThousands(s.experience)} XP` },
            { name: "Coins", value: s.totalCoins },
            { name: "Coins earned", value: s.totalCoinsEarned },
            { name: "Coins spent", value: s.totalCoinsSpent },
            { name: "Predictions", value: s.totalPredictions },
            { name: "Won", value: s.correctPredictions, note: `${s.accuracyPercentage.toFixed(1)}% of them` },
            { name: "Won in a row", value: s.currentStreak },
          ]}
        />
      )}
    </Panel>
  );
}
