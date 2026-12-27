"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/components/auth/auth-provider";
import { focusOf } from "@/lib/focus";
import { findPage, hrefFor, tabsOf } from "@/lib/navigation/app-nav";
import { cn } from "@/lib/utils";

import { barCell, barMark, barRule, barTitle } from "./bar";
import { FourWeeks } from "./four-weeks";

/** The name of the section you are in, with its pages as tabs. On a phone the menu below already says the name. */
export function PageHead({ isTitle = false }: { /** The page has no other heading. */ isTitle?: boolean }) {
  const { user } = useAuth();
  const found = findPage(usePathname());
  if (!found) return null;
  const { section, page } = found;
  const tabs = tabsOf(section, page);
  const Name = isTitle ? "h1" : "p";
  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-1", isTitle && (tabs.length ? "max-stage:px-2" : "max-stage:sr-only"))}>
      {tabs.length ? (
        <>
          <Name className={cn("flex-none px-1.5 max-stage:sr-only", barTitle)}>{section.title}</Name>
          <span aria-hidden="true" className={cn(barRule, "mx-1 max-stage:hidden")} />
          {/* As high as the bar: what scrolls sideways cuts off anything that hangs out of it. */}
          <nav aria-label={section.title} className="flex h-[var(--bar)] min-w-0 gap-0.5 overflow-x-auto [scrollbar-width:none] stage:-mb-2">
            {tabs.map((tab) => (
              <Link
                key={tab.href}
                href={hrefFor(tab, user?.username) ?? "#"}
                aria-current={tab === page ? "page" : undefined}
                className={cn("group/tab flex flex-none items-center outline-none stage:pb-2", tab === page && barMark)}
              >
                <span className="flex h-[34px] items-center rounded-key px-2.5 font-medium text-ink-mid max-stage:px-2 outline-ring transition-colors group-hover/tab:text-ink group-focus-visible/tab:-outline-offset-2 group-focus-visible/tab:outline-2 group-focus-visible/tab:outline-solid group-aria-[current=page]/tab:font-semibold group-aria-[current=page]/tab:text-ink lg:h-8">
                  {tab.title}
                </span>
              </Link>
            ))}
          </nav>
        </>
      ) : (
        <>
          <Name className={cn("flex-none px-1.5", barCell, barMark, barTitle)}>{section.title}</Name>
          {section.id === "home" && focusOf(user) !== "f1" ? <FourWeeks /> : null}
        </>
      )}
    </div>
  );
}
