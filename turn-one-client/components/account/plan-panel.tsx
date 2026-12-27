"use client";

import { format } from "date-fns";
import Link from "next/link";
import { useState } from "react";

import { buttonClass, linkClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { isUpgrade, PLAN_NUMBERS } from "@/lib/account";
import { getAuthToken } from "@/lib/auth-utils";
import { notifyBalanceChanged } from "@/lib/balance-events";
import { planCopy, PLANS, tokensLine, type PlanCopy } from "@/lib/plans";
import { fetchWithAuth, serverSentence } from "@/lib/userService";
import { ACCOUNT_PANELS } from "@/lib/workbench/levels";

import type { Account } from "./account-desk";
import { Said, type Answer } from "./said";
import { useReturnFocus } from "./use-return-focus";

/** What you have and what the others have. Until there is billing, only an admin's account can change it. */
export function PlanPanel({ account: { profile, tokenStatus }, onChanged }: { account: Account; onChanged: () => void }) {
  const isAdmin = useIsAdmin();
  const mine = planCopy(profile.plan);
  const [asked, setAsked] = useState<PlanCopy | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const focus = useReturnFocus();
  const goesUp = asked ? isUpgrade(mine.type, asked.type) : true;

  async function change(plan: PlanCopy) {
    setBusy(true);
    setAnswer(null);
    const way = isUpgrade(mine.type, plan.type) ? "upgrade" : "downgrade";
    try {
      await fetchWithAuth(`subscription/${way}`, getAuthToken() ?? "", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(PLAN_NUMBERS[plan.type]) });
      setAnswer({ isProblem: false, text: `Your plan is ${plan.name} now.` });
      onChanged();
      notifyBalanceChanged();
    } catch (error) {
      setAnswer({ isProblem: true, text: serverSentence(error, "Your plan didn’t change. Try again.") });
    }
    setBusy(false);
  }

  return (
    <Panel title={ACCOUNT_PANELS.plan} className="flex-1">
      <Figures
        figures={[
          { name: "Your plan", value: mine.name, note: `$${mine.price} a month` },
          { name: "Tokens", value: tokenStatus?.tokensRemaining ?? profile.tokens },
          { name: "Coins", value: profile.coins },
          { name: "Days to the next tokens", value: tokenStatus?.daysUntilRefill ?? "–" },
        ]}
      />
      <Said answer={answer} className="px-edge pb-3" />
      <ul>
        {PLANS.map((plan) => (
          <li key={plan.type} className="border-t border-panel-line px-edge py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h4 className="font-semibold">
                {plan.name} <span className="font-figures font-medium text-ink-dim">${plan.price} a month</span>
              </h4>
              {plan.type === mine.type ? (
                <span className="text-ink-mid">Yours</span>
              ) : isAdmin ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    focus.remember();
                    setAsked(plan);
                  }}
                  className={buttonClass}
                >
                  Switch to {plan.name}
                </button>
              ) : null}
            </div>
            <p className="mt-0.5 text-ink-mid">{plan.tagline}</p>
            <ul className="mt-1 list-disc pl-4 text-ink-mid marker:text-ink-dim">
              {[...plan.includes, tokensLine(plan)].map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <PanelNote>
        {isAdmin ? null : "You can’t change your plan here yet. "}
        <Link href="/pricing" className={linkClass}>
          Compare the plans
        </Link>
      </PanelNote>
      <Confirm
        isOpen={asked !== null}
        onOpenChange={(isOpen) => {
          if (isOpen) return;
          setAsked(null);
          focus.giveBack();
        }}
        title={`Switch to ${asked?.name ?? ""}?`}
        text={
          goesUp
            ? `It costs $${asked?.price} a month and starts now.`
            : `It starts now, and what only ${mine.name} has goes with it.${profile.planEndDate ? ` Your ${mine.name} period ran to ${format(new Date(profile.planEndDate), "d MMM yyyy")}.` : ""}`
        }
        action="Switch plan"
        cancel={`Keep ${mine.name}`}
        isSafe={goesUp}
        onConfirm={() => asked && void change(asked)}
      />
    </Panel>
  );
}
