"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { CookieSettingsButton } from "@/components/analytics/cookie-settings-button";
import ProtectedRoute from "@/components/auth/protected-route";
import { LegalDisclaimer } from "@/components/footer/legal-disclaimer";
import { BalanceProvider } from "@/components/providers/balance-provider";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { useLinkStatus } from "@/hooks/use-link-status";
import { useNotificationStats } from "@/hooks/use-notification-stats";
import { SimFilterProvider } from "@/lib/simracing/sim-filter";

import { ClosedLine } from "./closed-line";
import { PhoneTabs } from "./phone-tabs";
import { Search } from "./search";
import { ShellContext } from "./shell-context";
import { SideMenu } from "./side-menu";
import { TopBar } from "./top-bar";
import { useSessions } from "./use-sessions";

/** What every app page sits in: the menu, the bar at the top, and search. */
export function AppFrame({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <BalanceProvider>
        <SimFilterProvider>
          <Frame>{children}</Frame>
        </SimFilterProvider>
      </BalanceProvider>
    </ProtectedRoute>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const [layers, setLayers] = useState<HTMLElement | null>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [isSearching, setSearching] = useState(false);
  const link = useLinkStatus();
  const unread = useNotificationStats().stats.unreadCount;
  const isAdmin = useIsAdmin();
  const sessions = useSessions();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      setSearching((was) => !was);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const shell = useMemo(() => ({ layers, bar, link, unread, isAdmin, sessions, openSearch: () => setSearching(true) }), [layers, bar, link, unread, isAdmin, sessions]);
  return (
    <ShellContext value={shell}>
      <div
        className="group/app scheme-dark min-h-dvh [--bar:50px] stage:[--bar:58px] bg-panel font-sans text-sm font-medium leading-normal text-ink stage:grid stage:grid-cols-[212px_minmax(0,1fr)]"
      >
        <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-[3px] focus:bg-ink focus:px-3 focus:py-2 focus:text-black">
          Skip to the page
        </a>
        <SideMenu />
        <div className="flex min-h-dvh min-w-0 flex-col max-stage:pb-[calc(54px+env(safe-area-inset-bottom))]">
          <TopBar barRef={setBar} />
          <div id="content" tabIndex={-1} className="flex-1 bg-background text-base font-normal text-foreground outline-none">
            <ClosedLine />
            {children}
          </div>
          <AppFooter />
        </div>
        <PhoneTabs />
        <div ref={setLayers} />
        <Search isOpen={isSearching} onOpenChange={setSearching} />
      </div>
    </ShellContext>
  );
}

const footerLink = "transition-colors hover:text-ink";

/** Left out on pages that fill the screen with panels (`data-desk`). */
function AppFooter() {
  return (
    <footer className="bg-background px-4 pb-6 pt-10 text-[13px] text-ink-dim group-has-[[data-desk]]/app:hidden sm:px-6 lg:px-8">
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
        <li>
          <Link href="/contact" className={footerLink}>
            Support
          </Link>
        </li>
        <li>
          <Link href="/terms" className={footerLink}>
            Terms
          </Link>
        </li>
        <li>
          <Link href="/privacy" className={footerLink}>
            Privacy
          </Link>
        </li>
        <li>
          <CookieSettingsButton className={footerLink} />
        </li>
      </ul>
      <LegalDisclaimer className="mt-3 max-w-[90ch] !text-[13px] !text-ink-dim" />
    </footer>
  );
}
