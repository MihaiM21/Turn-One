"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { ACCOUNT_MENU, ADMIN_SECTION, findPage, MENU, PHONE_TABS } from "@/lib/navigation/app-nav";

import { AccountSummary, useSignOut } from "./account-menu";
import { Icon } from "./icons";
import { LinkCard, MenuLinks, rowClass } from "./menu-links";
import { useShell } from "./shell-context";

const tabClass = "flex flex-1 flex-col items-center justify-center gap-[3px] text-xs font-medium text-ink-dim transition-colors aria-[current=page]:text-ink data-[state=open]:text-ink";
const IN_BAR = MENU.filter((s) => PHONE_TABS.includes(s.id));
const BEHIND_MORE = MENU.filter((s) => !PHONE_TABS.includes(s.id));

/** The menu on a phone: four sections at the bottom of the screen, and everything else behind "More". */
export function PhoneTabs() {
  const { layers, isAdmin } = useShell();
  const current = findPage(usePathname())?.section.id;
  const [isOpen, setOpen] = useState(false);
  const signOut = useSignOut();
  const close = () => setOpen(false);
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 bg-panel pb-[env(safe-area-inset-bottom)] stage:hidden">
      <div className="flex h-[54px]">
        {IN_BAR.map((section) => (
          <Link key={section.id} href={section.pages[0].href} aria-current={section.id === current ? "page" : undefined} className={tabClass}>
            <Icon name={section.id} />
            {section.title}
          </Link>
        ))}
        <Dialog.Root open={isOpen} onOpenChange={setOpen}>
          <Dialog.Trigger aria-current={current && !IN_BAR.some((s) => s.id === current) ? "page" : undefined} className={tabClass}>
            <Icon name="more" />
            More
          </Dialog.Trigger>
          <Dialog.Portal container={layers}>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 stage:hidden" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-auto rounded-t-lg bg-panel px-edge pb-[calc(12px+env(safe-area-inset-bottom))] text-base text-ink outline-none stage:hidden"
            >
              <div className="flex h-[52px] items-center justify-between pl-2">
                <Dialog.Title className="text-[17px] font-semibold">More</Dialog.Title>
                <Dialog.Close aria-label="Close" className="grid size-11 place-items-center text-ink-mid">
                  <Icon name="close" />
                </Dialog.Close>
              </div>
              <LinkCard onNavigate={close} />
              <div className="mt-2">
                <MenuLinks sections={[...BEHIND_MORE, ...ACCOUNT_MENU, ...(isAdmin ? [ADMIN_SECTION] : [])]} rowHeight="h-11" onNavigate={close} />
              </div>
              <div className="mt-2 flex items-end justify-between gap-4 border-t border-panel-active px-2 pt-3">
                <div className="min-w-0 text-sm">
                  <AccountSummary />
                </div>
                <button type="button" onClick={signOut} className={`${rowClass} h-11 !w-auto flex-none`}>
                  <Icon name="out" />
                  Sign out
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </nav>
  );
}
