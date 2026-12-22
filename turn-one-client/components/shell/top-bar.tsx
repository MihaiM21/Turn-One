"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Select } from "@/components/lap/select";
import { findPage, hrefFor, tabsOf } from "@/lib/navigation/app-nav";
import { useSimFilter, usesSimFilter } from "@/lib/simracing/sim-filter";
import { SIM_FILTERS } from "@/lib/simracing/sims";

import { Icon } from "./icons";
import { useShell } from "./shell-context";

const nothing = () => () => {};
const isApple = () => /mac|iphone|ipad/i.test(navigator.platform);

export function TopBar({ barRef }: { barRef: (element: HTMLElement | null) => void }) {
  const { openSearch, unread } = useShell();
  const path = usePathname();
  const { filter, setFilter } = useSimFilter();
  const commandKey = useSyncExternalStore(nothing, isApple, () => false) ? "⌘ K" : "Ctrl K";
  return (
    <header className="sticky top-0 z-30 flex h-[50px] flex-none items-center gap-2 bg-panel px-2 stage:pl-0">
      {/* A page can put its own controls here (InBar). While it doesn't, its name and tabs are shown. */}
      <div ref={barRef} className="peer flex min-w-0 flex-1 items-center gap-2 empty:hidden" />
      <PageTabs path={path} />
      {usesSimFilter(path) && !path.startsWith("/simracing/sessions/") ? <Select label="Sim" hideLabel value={filter} options={SIM_FILTERS} onChange={setFilter} /> : null}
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
        className="relative grid size-[34px] flex-none place-items-center rounded-[3px] text-ink-mid transition-colors hover:bg-panel-raised hover:text-ink lg:size-[30px]"
      >
        <Icon name="bell" />
        {unread ? <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-[7px] rounded-full bg-crimson" /> : null}
      </Link>
    </header>
  );
}

function PageTabs({ path }: { path: string }) {
  const { user } = useAuth();
  const found = findPage(path);
  if (!found) return <div className="hidden flex-1 peer-empty:block" />;
  const { section, page } = found;
  const tabs = tabsOf(section, page);
  return (
    <div className="hidden min-w-0 flex-1 items-center gap-1 peer-empty:flex">
      <p className={`flex-none px-1.5 text-[17px] font-semibold text-ink ${tabs.length ? "max-stage:sr-only" : ""}`}>{section.title}</p>
      {tabs.length ? (
        <nav aria-label={section.title} className="flex min-w-0 gap-0.5 overflow-x-auto [scrollbar-width:none]">
          {tabs.map((tab) => (
            <Link
              key={tab.href}
              href={hrefFor(tab, user?.username) ?? "#"}
              aria-current={tab === page ? "page" : undefined}
              className="flex h-[34px] flex-none items-center rounded-[3px] px-2.5 font-medium text-ink-mid transition-colors hover:bg-panel-raised hover:text-ink aria-[current=page]:bg-panel-active aria-[current=page]:font-semibold aria-[current=page]:text-ink lg:h-[30px]"
            >
              {tab.title}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
