"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/components/auth/auth-provider";
import { findPage, hrefFor, tabsOf } from "@/lib/navigation/app-nav";
import { cn } from "@/lib/utils";

/** The name of the section you are in, with its pages as tabs. On a phone the menu below already says the name. */
export function PageHead({ isTitle = false }: { /** The page has no other heading. */ isTitle?: boolean }) {
  const { user } = useAuth();
  const found = findPage(usePathname());
  if (!found) return null;
  const { section, page } = found;
  const tabs = tabsOf(section, page);
  const Name = isTitle ? "h1" : "p";
  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-1", isTitle && (tabs.length ? "max-stage:px-2 max-stage:pb-2.5" : "max-stage:sr-only"))}>
      <Name className={cn("flex-none px-1.5 text-[17px] font-semibold text-ink", tabs.length > 0 && "max-stage:sr-only")}>{section.title}</Name>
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
