"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Logo } from "@/components/site-v2/logo";
import { GoLink } from "@/components/site-v2/ui";
import { BETA_SIGNUP_HREF, isCurrent, SIGN_IN_HREF, SITE_NAV } from "@/lib/navigation/site-nav";
import { cn } from "@/lib/utils";

const EASE = "duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

/** Open and full width at the top of a page, a floating island once you scroll. */
export function SiteHeader() {
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const [island, setIsland] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let queued = false;
    const update = () => {
      setIsland(window.scrollY > 24);
      queued = false;
    };
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const closeMenu = () => menu.current?.close();
  const action = isAuthenticated ? { href: "/dashboard", label: "Dashboard" } : { href: BETA_SIGNUP_HREF, label: "Join the beta" };

  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 transition-[padding]", EASE, island && "pt-3")}>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-10 focus:bg-bone focus:px-3 focus:py-2 focus:font-semibold focus:text-background"
      >
        Skip to content
      </a>

      <nav
        aria-label="Main"
        className={cn(
          "mx-auto flex items-center border transition-[width,max-width,height,border-radius,background-color,border-color,box-shadow]",
          EASE,
          island
            ? "h-[58px] w-[calc(100%-1.5rem)] max-w-[1080px] rounded-2xl border-white/12 bg-[#070707]/85 px-4 shadow-[0_18px_50px_-18px_#000] backdrop-blur-xl lg:px-6"
            : "h-[62px] w-full max-w-[1288px] border-transparent px-4 lg:h-[72px] lg:px-6",
        )}
      >
        <Link href="/" aria-label="Turn One, home" className="-m-2 p-2">
          <Logo className="h-[30px] w-[38px]" />
        </Link>

        <ul className="ml-3 hidden lg:flex xl:ml-6">
          {SITE_NAV.map((item) => {
            const current = isCurrent(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "font-display relative inline-flex h-11 items-center px-2.5 text-[15px] font-semibold tracking-[0.05em] transition-colors hover:text-white xl:px-3.5 xl:tracking-[0.09em]",
                    "after:absolute after:bottom-1.5 after:left-1/2 after:h-0.5 after:w-[18px] after:-translate-x-1/2 after:bg-crimson after:transition-transform after:duration-300",
                    current ? "text-white after:scale-x-100" : "text-[#b4b4b4] after:scale-x-0",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="ml-auto flex items-center gap-2">
          {isAuthenticated ? null : (
            <Link href={SIGN_IN_HREF} className="hidden h-10 items-center px-3 text-[15px] font-semibold text-bone transition-colors hover:text-white lg:inline-flex">
              Sign in
            </Link>
          )}
          <GoLink compact tone={island ? "main" : "quiet"} href={action.href}>
            {action.label}
          </GoLink>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => menu.current?.showModal()}
            className="h-11 px-2 text-base font-semibold text-bone lg:hidden"
          >
            Menu
          </button>
        </div>
      </nav>

      <dialog
        ref={menu}
        aria-label="Menu"
        className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-[#070707] p-5 text-white"
      >
        <button type="button" onClick={closeMenu} className="ml-auto block h-11 px-2 text-[17px] font-semibold">
          Close
        </button>
        <ul>
          {[...SITE_NAV, ...(isAuthenticated ? [] : [{ href: SIGN_IN_HREF, label: "Sign in" }]), action].map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={closeMenu}
                aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
                className="font-display block py-1 text-[clamp(2.25rem,12vw,2.9rem)] leading-tight tracking-normal aria-[current]:text-crimson"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </dialog>
    </header>
  );
}
