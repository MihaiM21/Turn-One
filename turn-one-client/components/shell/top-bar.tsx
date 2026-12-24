"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { Select } from "@/components/workbench/select";
import { useSimFilter, usesSimFilter } from "@/lib/simracing/sim-filter";
import { SIM_FILTERS } from "@/lib/simracing/sims";
import { cn } from "@/lib/utils";

import { barKey, barRule, barWell } from "./bar";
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
    <header className="group/bar bar-strip sticky top-0 z-30 flex h-[var(--bar)] flex-none items-center gap-2 px-2 stage:pb-2 stage:pl-0 stage:[--bar-x:-212px]">
      {/* A page can put its own controls here (InBar). While it doesn't, its name and tabs are shown. */}
      <div ref={barRef} className="peer flex min-w-0 flex-1 items-center gap-2 empty:hidden" />
      <div className="hidden min-w-0 flex-1 peer-empty:flex">
        <PageHead />
      </div>
      {hasFilter ? <Select label="Sim" hideLabel value={filter} options={SIM_FILTERS} onChange={setFilter} className={barKey} /> : null}
      {/* Between what belongs to the page and what belongs to the app. */}
      <span aria-hidden="true" className={cn(barRule, !hasFilter && "hidden peer-has-[button]:block")} />
      <button
        type="button"
        onClick={openSearch}
        aria-label="Search"
        className={cn("flex h-[34px] flex-none items-center gap-2 rounded-[3px] px-2.5 font-semibold transition-colors lg:h-[30px]", barWell)}
      >
        <Icon name="search" className="size-3.5 stroke-[1.8]" />
        <span className="hidden lg:inline group-has-[[data-crowded]]/bar:max-xl:hidden">Search</span>
        <kbd className="hidden rounded-[2px] bg-[var(--bar-cap)] px-1.5 py-px font-sans text-[11.5px] font-medium text-ink-dim shadow-[0_0_0_1px_var(--bar-cap-edge)] lg:inline group-has-[[data-crowded]]/bar:max-xl:hidden">{commandKey}</kbd>
      </button>
      <Link
        href="/notifications"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className={cn(
          "relative grid size-[34px] flex-none place-items-center rounded-[3px] text-ink-mid transition-colors hover:text-ink lg:size-[30px]",
          barKey,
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
