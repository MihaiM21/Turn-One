import type React from "react"
import { MainNav } from "@/components/navigation/main-nav"
import { MainFooter } from "@/components/footer/main-footer"
import { isV2 } from "@/lib/ui-v2"

// Public, no auth — same reasoning as app/plot/layout.tsx.
export default function F1SessionLayout({ children }: { children: React.ReactNode }) {
  return (
    // In v2 the shell has the background and the header floats over the page, so pages that don't open
    // with a scene start below it.
    <div className={isV2("site") ? "pt-[72px] has-[[data-scene]]:pt-0" : "min-h-screen bg-black"}>
      <MainNav />
      <main>{children}</main>
      {isV2("site") ? null : <MainFooter />}
    </div>
  )
}
