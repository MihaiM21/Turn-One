"use client";

import { useState } from "react";

import { Said, type Answer } from "@/components/account/said";
import { useReturnFocus } from "@/components/account/use-return-focus";
import { useBalance } from "@/components/providers/balance-provider";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Setting } from "@/components/workbench/setting";
import { useAnswer } from "@/hooks/use-answer";
import { getAuthToken } from "@/lib/auth-utils";
import { notifyBalanceChanged } from "@/lib/balance-events";
import { storeItems, type StoreItem } from "@/lib/constants/store_items";
import { groupThousands } from "@/lib/lap/format";
import { coinsPerToken } from "@/lib/store";
import { claimStarterPack, getStarterPackStatus, purchaseTokens, serverSentence } from "@/lib/userService";
import { STORE_PANELS } from "@/lib/workbench/levels";

const WELCOME = "starter-pack-free";
const PACKS = storeItems.filter((item) => item.id !== WELCOME);
const welcomePack = storeItems.find((item) => item.id === WELCOME);

export function PacksPanel() {
  const { coins, tokens, loading } = useBalance();
  const welcome = useAnswer<boolean>("welcome", async () => !!(await getStarterPackStatus(getAuthToken() ?? ""))?.data?.hasClaimed);
  const [asked, setAsked] = useState<StoreItem | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const focus = useReturnFocus();

  const ask = (item: StoreItem) => {
    if (isBusy) return;
    focus.remember();
    setAsked(item);
  };

  async function buy(item: StoreItem) {
    setBusy(true);
    setAnswer(null);
    const isWelcome = item.id === WELCOME;
    const otherwise = isWelcome ? "The welcome pack didn’t arrive. Try again." : "Nothing was bought. Try again.";
    try {
      const token = getAuthToken() ?? "";
      const result = isWelcome ? await claimStarterPack(token) : await purchaseTokens(token, item.id);
      // Balances come from the server and are never worked out here.
      if (!result?.success) throw new Error(result?.message ? `API error: ${result.message}` : otherwise);
      if (isWelcome) welcome.put(true);
      notifyBalanceChanged();
      setAnswer({ isProblem: false, text: isWelcome ? "500 coins and 50 tokens are yours." : `You bought ${item.tokenAmount} tokens.` });
    } catch (error) {
      setAnswer({ isProblem: true, text: serverSentence(error, otherwise) });
    }
    setBusy(false);
  }

  const columns: Column<StoreItem>[] = [
    { title: "Tokens", isName: true, cell: (item) => <b className="font-semibold">{item.tokenAmount}</b> },
    { title: "Coins", cell: (item) => <span className={coins < item.price ? "text-ink-dim" : undefined}>{groupThousands(item.price)}</span> },
    { title: "Coins a token", cell: (item) => coinsPerToken(item.price, item.tokenAmount ?? 1), className: "@max-[420px]:hidden" },
    {
      title: "Buy",
      hideTitle: true,
      cell: (item) =>
        coins < item.price ? (
          <span className="text-ink-dim">{groupThousands(item.price - coins)} coins short</span>
        ) : (
          <button type="button" aria-label={`Buy ${item.tokenAmount} tokens`} onClick={() => ask(item)} className={`${buttonClass} my-1`}>
            Buy
          </button>
        ),
    },
  ];

  return (
    <Panel title={STORE_PANELS.packs} className="flex-1">
      {loading ? (
        <PanelNote>Loading your coins…</PanelNote>
      ) : (
        <>
          <Figures figures={[{ name: "Coins", value: coins }, { name: "Tokens", value: tokens }]} />
          <Said answer={answer} className="px-edge pb-3" />
          {welcome.data === false && welcomePack ? (
            <Setting name="Welcome pack" text="500 coins and 50 tokens, free, once.">
              <button type="button" disabled={isBusy} onClick={() => ask(welcomePack)} className={mainButtonClass}>
                Claim it
              </button>
            </Setting>
          ) : null}
          {welcome.error ? <PanelNote>We couldn’t check your welcome pack. Open the page again in a minute.</PanelNote> : null}
          <DataTable columns={columns} rows={PACKS} rowKey={(item) => item.id} />
          <div className="border-t border-panel-line pt-2.5">
            <PanelNote>A plot in the plot generator costs tokens; your own laps never do. Your plan adds tokens every month. Coins come from predictions, trivia and the daily gift.</PanelNote>
          </div>
        </>
      )}
      <Confirm
        isOpen={asked !== null}
        onOpenChange={(isOpen) => {
          if (isOpen) return;
          setAsked(null);
          focus.giveBack();
        }}
        title={asked?.id === WELCOME ? "Claim the welcome pack?" : `Buy ${asked?.tokenAmount} tokens?`}
        text={
          !asked
            ? ""
            : asked.id === WELCOME
              ? "500 coins and 50 tokens. It can be claimed once."
              : `${groupThousands(asked.price)} coins of your ${groupThousands(coins)}, which leaves ${groupThousands(coins - asked.price)}.`
        }
        action={asked?.id === WELCOME ? "Claim it" : "Buy them"}
        cancel="Not now"
        isSafe
        onConfirm={() => asked && void buy(asked)}
      />
    </Panel>
  );
}
