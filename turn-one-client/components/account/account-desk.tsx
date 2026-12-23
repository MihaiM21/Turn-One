"use client";

import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useAnswer } from "@/hooks/use-answer";
import { getAuthToken } from "@/lib/auth-utils";
import { useBalanceRefresh } from "@/lib/balance-events";
import { fetchTokenStatus, fetchUserProfile } from "@/lib/userService";
import { ACCOUNT_LAYOUTS, ACCOUNT_PANELS, type AccountPanelId } from "@/lib/workbench/levels";
import type { TokenStatus, UserProfile } from "@/types/user-types";

import { PasswordPanel } from "./password-panel";
import { PlanPanel } from "./plan-panel";
import { ProfilePanel } from "./profile-panel";

const IDS = Object.keys(ACCOUNT_PANELS) as AccountPanelId[];

export type Profile = UserProfile & { isEmailConfirmed?: boolean };

export interface Account {
  profile: Profile;
  /** Undefined when only this can't be read. */
  tokenStatus: TokenStatus | undefined;
}

async function load(): Promise<Account> {
  const token = getAuthToken() ?? "";
  const [profile, tokenStatus] = await Promise.all([fetchUserProfile(token), fetchTokenStatus(token).catch(() => undefined)]);
  return { profile, tokenStatus };
}

/** Who you are, what you pay for, and your password. */
export function AccountDesk() {
  const account = useAnswer("account", load);
  useBalanceRefresh(account.reload);

  const panel = (id: AccountPanelId) => {
    if (!account.data) {
      return {
        node: (
          <Panel title={ACCOUNT_PANELS[id]} className="flex-1">
            <PanelNote>{account.error ? "Your account didn’t load. Open the page again in a minute." : "Loading your account…"}</PanelNote>
          </Panel>
        ),
      };
    }
    if (id === "profile") return { node: <ProfilePanel profile={account.data.profile} onSaved={account.reload} /> };
    if (id === "plan") return { node: <PlanPanel account={account.data} onChanged={account.reload} /> };
    return { node: <PasswordPanel email={account.data.profile.email} /> };
  };
  return <Desk page="account" ids={IDS} names={ACCOUNT_PANELS} layouts={ACCOUNT_LAYOUTS} panel={panel} />;
}
