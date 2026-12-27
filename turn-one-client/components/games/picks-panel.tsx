import { format } from "date-fns";
import Link from "next/link";

import { useBalance } from "@/components/providers/balance-provider";
import { buttonClass } from "@/components/workbench/button";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import { STATUS_WORDS } from "@/lib/games/predictions";
import { groupThousands } from "@/lib/lap/format";
import { WEEK_PANELS } from "@/lib/workbench/levels";
import { PredictionStatus, type Prediction, type UserStats } from "@/types/game-types";

const SHOWN = 5;

const COLUMNS: Column<Prediction>[] = [
  { title: "Race", isName: true, cell: (p) => <b className="font-semibold">{p.raceName}</b>, className: "max-w-[220px] truncate" },
  { title: "Date", cell: (p) => format(new Date(p.raceDateTime), "d MMM"), className: "@max-[420px]:hidden" },
  { title: "Stake", cell: (p) => groupThousands(p.coinsWagered) },
  { title: "Won", cell: (p) => (p.status !== PredictionStatus.PENDING && p.coinsEarned > 0 ? <span className="text-gained">+{groupThousands(p.coinsEarned)}</span> : <None />) },
  { title: "State", cell: (p) => (p.status === PredictionStatus.PENDING ? "Waiting" : STATUS_WORDS[p.status]) },
];

export function PicksPanel({ predictions, stats }: { predictions: ReturnType<typeof useAnswer<Prediction[]>>; stats: UserStats | undefined }) {
  const { coins } = useBalance();
  const all = predictions.data;
  return (
    <Panel
      title={WEEK_PANELS.picks}
      className="flex-1"
      tools={
        <Link href="/games?tab=my-predictions" className={toolClass}>
          See all of them
        </Link>
      }
    >
      <Figures
        figures={[
          { name: "Rank", value: stats?.globalRank ? `#${groupThousands(stats.globalRank)}` : "–" },
          { name: "Level", value: stats?.level ?? "–" },
          { name: "Coins", value: coins },
          { name: "Won in a row", value: stats?.currentStreak ?? "–" },
        ]}
      />
      {!all ? (
        <PanelNote>{predictions.error ? "Your predictions didn’t load. Open the page again in a minute." : "Loading your predictions…"}</PanelNote>
      ) : all.length === 0 ? (
        <>
          <PanelNote>You haven’t predicted a race yet.</PanelNote>
          <div className="px-edge pb-3">
            <Link href="/games?tab=predictions" className={buttonClass}>
              Make your first prediction
            </Link>
          </div>
        </>
      ) : (
        <DataTable columns={COLUMNS} rows={all.slice(0, SHOWN)} rowKey={(p) => p.id ?? p.raceId} />
      )}
    </Panel>
  );
}
