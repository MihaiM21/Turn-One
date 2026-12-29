"use client";

import { Desk } from "@/components/workbench/desk";
import { REWARDS_LAYOUTS, REWARDS_PANELS, type RewardsPanelId } from "@/lib/workbench/levels";

import { BalancePanel } from "./balance-panel";
import { EarnPanel } from "./earn-panel";

const IDS = Object.keys(REWARDS_PANELS) as RewardsPanelId[];
const panel = (id: RewardsPanelId) => ({ node: id === "balance" ? <BalancePanel /> : <EarnPanel /> });

/** Coins and levels: a game beside the driving, which never needs them. */
export const RewardsDesk = () => <Desk page="rewards" ids={IDS} names={REWARDS_PANELS} layouts={REWARDS_LAYOUTS} panel={panel} />;
