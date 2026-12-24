"use client";

import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { useBalanceRefresh } from "@/lib/balance-events";
import { coinService } from "@/lib/gameService";
import { STORE_LAYOUTS, STORE_PANELS, type StorePanelId } from "@/lib/workbench/levels";

import { HistoryPanel } from "./history-panel";
import { PacksPanel } from "./packs-panel";

const IDS = Object.keys(STORE_PANELS) as StorePanelId[];

/** Tokens for coins, and where the coins went. */
export function StoreDesk() {
  const history = useAnswer("coins", () => coinService.getTransactions(50));
  useBalanceRefresh(history.reload);
  const panel = (id: StorePanelId) => ({ node: id === "packs" ? <PacksPanel /> : <HistoryPanel history={history} /> });
  return <Desk page="store" ids={IDS} names={STORE_PANELS} layouts={STORE_LAYOUTS} panel={panel} />;
}
