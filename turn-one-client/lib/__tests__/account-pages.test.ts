import { describe, expect, it } from "vitest";

import { isUpgrade, passwordProblem } from "@/lib/account";
import { newestFirst, typeWord, type Notification } from "@/lib/inbox";
import { coinsPerToken, coinTotals, filterCoins } from "@/lib/store";
import type { CoinTransaction } from "@/types/game-types";

describe("account", () => {
  it("refuses a password that is short or typed two ways", () => {
    expect(passwordProblem("abcdef", "abcdeg")).toMatch("match");
    expect(passwordProblem("abc", "abc")).toMatch("6");
    expect(passwordProblem("abcdef", "abcdef")).toBeNull();
  });

  it("knows which way a plan change goes", () => {
    expect(isUpgrade("BASIC", "PRO")).toBe(true);
    expect(isUpgrade("ELITE", "PRO")).toBe(false);
  });
});

describe("store", () => {
  const coins = [{ amount: 50 }, { amount: -500 }, { amount: -100 }] as CoinTransaction[];

  it("sums and filters the coins", () => {
    expect(coinTotals(coins)).toEqual({ earned: 50, spent: 600 });
    expect(filterCoins(coins, "spent")).toHaveLength(2);
    expect(filterCoins(coins, "all")).toHaveLength(3);
  });

  it("works out the price of one token", () => {
    expect(coinsPerToken(2000, 60)).toBe(33.3);
  });
});

describe("notifications", () => {
  it("puts the newest first", () => {
    const list = [{ receivedAt: "2026-01-01T00:00:00Z" }, { receivedAt: "2026-02-01T00:00:00Z" }] as Notification[];
    expect(newestFirst(list)[0]).toBe(list[1]);
    expect(typeWord("WARNING")).toBe("Warning");
  });
});
