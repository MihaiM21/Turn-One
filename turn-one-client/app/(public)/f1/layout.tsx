import type React from "react"

/** The header floats over the page, so pages that don't open with a scene start below it. */
export default function F1SessionLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-[72px] has-[[data-scene]]:pt-0">
      <main>{children}</main>
    </div>
  )
}
