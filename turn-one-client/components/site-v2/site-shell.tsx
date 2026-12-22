import type { ReactNode } from "react";

import { RigStage } from "@/components/rig/stage";
import { SiteFooter } from "@/components/site-v2/site-footer";
import { SiteHeader } from "@/components/site-v2/site-header";
import { FONTS_V2 } from "@/lib/fonts-v2";

/**
 * What every v2 public page shares. It sits in the `(public)` layout, so it stays mounted while you
 * move between pages; the 3D instrument lives here for the same reason and flies from one page's
 * drawing to the next.
 */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div data-ui="v2" className={`${FONTS_V2} scheme-dark min-h-screen bg-background font-sans text-[17px] font-medium leading-normal text-bone`}>
      <RigStage />
      <SiteHeader />
      <div id="content" tabIndex={-1} className="relative z-1 outline-none">
        {children}
      </div>
      <SiteFooter />
    </div>
  );
}
