"use client";

import { format } from "date-fns";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { useBalance } from "@/components/providers/balance-provider";
import { mainButtonClass } from "@/components/workbench/button";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { notifyBalanceChanged, useBalanceRefresh } from "@/lib/balance-events";
import { nextGiftAt } from "@/lib/daily-gift";
import { checkDailyGiftStatus, claimDailyGift } from "@/lib/dailyGiftService";
import { coinService } from "@/lib/gameService";
import { groupThousands } from "@/lib/lap/format";
import { getLevelProgress, type LevelProgress } from "@/lib/levelSystemService";
import { cn } from "@/lib/utils";
import { REWARDS_PANELS } from "@/lib/workbench/levels";
import type { CoinTransaction } from "@/types/game-types";

const SHOWN = 50;

interface Rewards {
  progress: LevelProgress;
  canClaim: boolean;
  /** Undefined when only the history can't be read. */
  history: CoinTransaction[] | undefined;
}

const token = () => {
  try {
    return localStorage.getItem("token") ?? "";
  } catch {
    return "";
  }
};

const load = async (): Promise<Rewards> => {
  const [progress, gift, history] = await Promise.all([getLevelProgress(token()), checkDailyGiftStatus(token()), coinService.getTransactions(SHOWN).catch(() => undefined)]);
  return { progress, canClaim: gift.canClaimDailyGift, history };
};

const COLUMNS: Column<CoinTransaction>[] = [
  { title: "What for", isName: true, value: (t) => t.description, cell: (t) => <b className="font-semibold">{t.description}</b>, className: "max-w-[340px] truncate" },
  { title: "When", value: (t) => new Date(t.createdAt).getTime(), cell: (t) => format(new Date(t.createdAt), "d MMM, HH:mm") },
  { title: "Coins", value: (t) => t.amount, cell: (t) => <span className={cn("font-semibold", t.amount > 0 && "text-gained")}>{`${t.amount > 0 ? "+" : "−"}${groupThousands(Math.abs(t.amount))}`}</span> },
];

/** What you have, today's gift, and where the coins came from. */
export function BalancePanel() {
  const { coins, tokens } = useBalance();
  const [rewards, setRewards] = useState<Rewards | null | undefined>(null);
  const [isClaiming, setClaiming] = useState(false);

  const reload = useCallback(() => {
    load().then(setRewards, () => setRewards((old) => old ?? undefined));
  }, []);
  useEffect(reload, [reload]);
  // Also when coins are spent elsewhere, and when the driver comes back to the page another day.
  useBalanceRefresh(reload);

  async function claim() {
    setClaiming(true);
    try {
      const gift = await claimDailyGift(token());
      if (gift.success) toast.success(`${gift.coins} coins and ${gift.experience} XP are yours.`);
      else toast.error("Today’s gift was claimed already.");
      notifyBalanceChanged();
    } catch {
      toast.error("The gift didn’t arrive. Try again.");
    }
    setClaiming(false);
  }

  if (!rewards) {
    return (
      <Panel title={REWARDS_PANELS.balance} className="flex-1">
        <PanelNote>{rewards === null ? "Loading…" : "Your coins didn’t load. Open the page again in a minute."}</PanelNote>
      </Panel>
    );
  }
  const { progress, canClaim, history } = rewards;
  const figures: [name: string, value: number][] = [
    ["Coins", coins],
    ["Tokens", tokens],
    ["Level", progress.currentLevel],
    [`XP to level ${progress.currentLevel + 1}`, Math.max(0, progress.experienceRequired - progress.currentExperience)],
  ];
  return (
    <Panel title={REWARDS_PANELS.balance} className="flex-1">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-x-4.5 gap-y-3 px-3 pb-3.5 pt-1">
        {figures.map(([name, value]) => (
          <div key={name}>
            <dt className="text-ink-dim">{name}</dt>
            <dd className="font-figures text-[1.42em] font-semibold leading-tight">{groupThousands(value)}</dd>
          </div>
        ))}
      </dl>
      <div className="px-3 pb-4">
        {canClaim ? (
          <button type="button" disabled={isClaiming} onClick={() => void claim()} className={mainButtonClass}>
            {isClaiming ? "Claiming…" : "Claim today’s gift"}
          </button>
        ) : (
          <p className="leading-snug text-ink-mid">Today’s gift is yours already. The next one is here at {format(nextGiftAt(new Date()), "HH:mm")}.</p>
        )}
      </div>
      {history === undefined ? (
        <PanelNote>Your coin history didn’t load. Open the page again in a minute.</PanelNote>
      ) : history.length ? (
        <DataTable columns={COLUMNS} rows={history} rowKey={(t) => t.id} sort={{ by: "When", descending: true }} />
      ) : (
        <PanelNote>Coins you earn and spend show up here.</PanelNote>
      )}
      {history?.length === SHOWN ? <p className="border-t border-panel-line px-3 py-2.5 text-[13px] text-ink-dim">The last {SHOWN}.</p> : null}
    </Panel>
  );
}
