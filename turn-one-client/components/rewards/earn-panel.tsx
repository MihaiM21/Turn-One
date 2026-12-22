import Link from "next/link";

import { buttonClass } from "@/components/workbench/button";
import { Panel } from "@/components/workbench/panel";
import { Setting } from "@/components/workbench/setting";
import { DAILY_GIFT } from "@/lib/daily-gift";
import { REWARDS_PANELS } from "@/lib/workbench/levels";

const WAYS: { name: string; text: string; go?: { label: string; href: string } }[] = [
  { name: "Daily gift", text: `${DAILY_GIFT.coins} coins and ${DAILY_GIFT.xp} XP, once a day. Signing in claims it for you.` },
  { name: "Trivia", text: "Coins and XP for a right answer, and a little XP for trying.", go: { label: "Play", href: "/games?tab=trivia" } },
  { name: "Predictions", text: "Put coins on who you think will win. Get it right and more come back.", go: { label: "Predict", href: "/games?tab=predictions" } },
  { name: "Coin store", text: "Where coins turn into tokens, which pay for plots in the F1 Archive.", go: { label: "Open", href: "/store" } },
];

/** Where coins and XP come from, and where coins go. */
export const EarnPanel = () => (
  <Panel title={REWARDS_PANELS.earn} className="flex-1">
    {WAYS.map(({ name, text, go }) => (
      <Setting key={name} name={name} text={text}>
        {go ? (
          <Link href={go.href} className={buttonClass}>
            {go.label}
          </Link>
        ) : null}
      </Setting>
    ))}
  </Panel>
);
