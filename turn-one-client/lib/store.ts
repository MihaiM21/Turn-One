import type { CoinTransaction } from "@/types/game-types";

export type CoinFilter = "spent" | "earned" | "all";

export const filterCoins = (list: CoinTransaction[], filter: CoinFilter) => (filter === "all" ? list : list.filter((t) => (filter === "earned" ? t.amount > 0 : t.amount < 0)));

/** What came in and what went out, both as positive numbers. */
export const coinTotals = (list: CoinTransaction[]) => ({
  earned: list.reduce((sum, t) => sum + Math.max(0, t.amount), 0),
  spent: list.reduce((sum, t) => sum - Math.min(0, t.amount), 0),
});

/** `33.3` */
export const coinsPerToken = (price: number, tokens: number) => Math.round((price / tokens) * 10) / 10;
