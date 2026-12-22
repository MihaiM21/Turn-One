"use client";

import Link from "next/link";

import { Logo } from "@/components/site-v2/logo";
import { ACCOUNT_MENU, ADMIN_SECTION, MENU } from "@/lib/navigation/app-nav";
import type { SimSession } from "@/lib/simracing/api";

import { AccountMenu } from "./account-menu";
import { LinkCard, MenuLinks } from "./menu-links";
import { RecentSessions } from "./recent-sessions";
import { useShell } from "./shell-context";

export function SideMenu({ sessions }: { sessions: SimSession[] | null | undefined }) {
  const { isAdmin } = useShell();
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col px-2 pb-2 stage:flex">
      <Link href="/dashboard" className="flex h-[50px] flex-none items-center gap-2.5 px-2 text-base font-bold tracking-[-0.01em] text-ink">
        <Logo className="h-[21px] w-[27px]" />
        Turn One
      </Link>
      <nav aria-label="Main">
        <MenuLinks sections={isAdmin ? [...MENU, ADMIN_SECTION] : MENU} rowHeight="h-8" />
      </nav>
      <h2 className="flex-none px-2 pb-1.5 pt-[18px] text-[13px] font-medium text-ink-dim">Recent sessions</h2>
      <div className="min-h-0 flex-1 overflow-auto font-figures [scrollbar-color:#3a3a3a_transparent] [scrollbar-width:thin]">
        <RecentSessions sessions={sessions} />
      </div>
      <div className="mb-1 mt-1.5 flex-none">
        <LinkCard />
      </div>
      <nav aria-label="You" className="flex-none">
        <MenuLinks sections={ACCOUNT_MENU} rowHeight="h-8" />
      </nav>
      <AccountMenu />
    </aside>
  );
}
