"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { Select } from "@/components/workbench/select";
import { useSimFilter, usesSimFilter } from "@/lib/simracing/sim-filter";
import { SIM_FILTERS } from "@/lib/simracing/sims";
import { cn } from "@/lib/utils";

import { Icon } from "./icons";
import { PageHead } from "./page-head";
import { useShell } from "./shell-context";

const nothing = () => () => {};
const isApple = () => /mac|iphone|ipad/i.test(navigator.platform);

export function TopBar({ barRef }: { barRef: (element: HTMLElement | null) => void }) {
  const { openSearch, unread, sessions } = useShell();
  const path = usePathname();
  const { filter, setFilter } = useSimFilter();
  const hasFilter = usesSimFilter(path) && !path.startsWith("/simracing/sessions/") && sessions.all?.length !== 0;
  const commandKey = useSyncExternalStore(nothing, isApple, () => false) ? "⌘ K" : "Ctrl K";
  return (
    <header className="sticky top-0 z-30 flex h-[50px] flex-none items-center gap-2 bg-panel px-2 stage:pl-0">
      {/* A page can put its own controls here (InBar). While it doesn't, its name and tabs are shown. */}
      <div ref={barRef} className="peer flex min-w-0 flex-1 items-center gap-2 empty:hidden" />
      <div className="hidden min-w-0 flex-1 peer-empty:flex">
        <PageHead />
      </div>
      {hasFilter ? <Select label="Sim" hideLabel value={filter} options={SIM_FILTERS} onChange={setFilter} /> : null}
      <button
        type="button"
        onClick={openSearch}
        aria-label="Search"
        className="flex h-[34px] flex-none items-center gap-2 rounded-[3px] bg-panel-raised px-2.5 font-semibold transition-colors hover:bg-panel-active lg:h-[30px]"
      >
        <Icon name="search" className="size-3.5 stroke-[1.8]" />
        <span className="hidden lg:inline">Search</span>
        <kbd className="hidden font-sans font-medium text-ink-dim lg:inline">{commandKey}</kbd>
      </button>
      <Link
        href="/notifications"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className={cn(
          "relative grid size-[34px] flex-none place-items-center rounded-[3px] text-ink-mid transition-colors hover:bg-panel-raised hover:text-ink lg:size-[30px]",
          // A phone has no room for both; the menu has them too.
          hasFilter && "max-stage:hidden",
        )}
      >
        <Icon name="bell" />
        {unread ? <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-[7px] rounded-full bg-crimson" /> : null}
      </Link>
    </header>
  );
}
