"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import Link from "next/link";

import { useAuth } from "@/components/auth/auth-provider";
import { useBalance } from "@/components/providers/balance-provider";
import { usePlan } from "@/hooks/use-plan";

import { rowClass } from "./menu-links";
import { useShell } from "./shell-context";

const item = "flex h-8 cursor-pointer items-center justify-between gap-4 rounded-[3px] px-2.5 font-medium text-ink outline-none data-[highlighted]:bg-[#383838]";

/**
 * Signs out and goes to the public site, with a fresh page: nothing of the driver's stays in memory, and the
 * guard around the app has no time to ask for a sign-in first.
 */
export function useSignOut() {
  const { logout } = useAuth();
  return () => {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full page load is the point
    window.location.assign("/");
    logout();
  };
}

/** Who is signed in, with what they have to spend. */
export function AccountSummary() {
  const { user } = useAuth();
  const { coins, tokens } = useBalance();
  return (
    <>
      <span className="block truncate font-semibold text-ink">{user?.username}</span>
      <span className="block truncate text-[13px] text-ink-dim">{user?.email}</span>
      <span className="mt-1 block text-[13px] text-ink-mid">
        {coins.toLocaleString("en")} coins, {tokens.toLocaleString("en")} tokens
      </span>
    </>
  );
}

export function AccountMenu() {
  const { user } = useAuth();
  const { plan } = usePlan();
  const { layers, unread } = useShell();
  const signOut = useSignOut();
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className={`${rowClass} h-9 data-[state=open]:bg-panel-raised`}>
        <span aria-hidden="true" className="grid size-[22px] flex-none place-items-center rounded-full bg-panel-active text-xs font-semibold uppercase text-ink">
          {user?.username?.[0] ?? "?"}
        </span>
        <span className="min-w-0 truncate">{user?.username ?? "Your account"}</span>
        <span className="ml-auto text-[13px] capitalize text-ink-dim">{plan === "BASIC" ? "Free" : plan.toLowerCase()}</span>
      </Dropdown.Trigger>
      <Dropdown.Portal container={layers}>
        <Dropdown.Content side="top" align="start" sideOffset={5} className="z-50 w-[232px] rounded bg-[#232323] p-1.5 text-sm text-ink shadow-[0_14px_44px_#000c]">
          <Dropdown.Label className="px-2.5 pb-2 pt-1">
            <AccountSummary />
          </Dropdown.Label>
          <Dropdown.Separator className="mx-1 mb-1.5 border-t border-[#3a3a3a]" />
          <Dropdown.Item asChild className={item}>
            <Link href="/account">Account</Link>
          </Dropdown.Item>
          <Dropdown.Item asChild className={item}>
            <Link href="/notifications">
              Notifications {unread ? <span className="text-ink-dim">{unread} unread</span> : null}
            </Link>
          </Dropdown.Item>
          {plan === "BASIC" ? (
            <Dropdown.Item asChild className={item}>
              <Link href="/pricing">See the plans</Link>
            </Dropdown.Item>
          ) : null}
          <Dropdown.Item onSelect={signOut} className={item}>
            Sign out
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
