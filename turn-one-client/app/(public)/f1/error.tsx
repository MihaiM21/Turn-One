"use client"

import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"

import { DeadEnd } from "@/components/site-v2/dead-end"
import { GoButton, GoLink } from "@/components/site-v2/ui"

// Most errors here are the F1 API not having answered yet. A server without a
// snapshot of the seasons (lib/f1/snapshot.ts) needs about two minutes to read
// them, and a page asked for in that time gives up after 10 s. It works a moment
// later, so the page asks again by itself instead of being a dead end.
const TRY_EVERY_MS = 10_000
const GIVE_UP_AFTER_MS = 4 * 60_000

/** The failure that is going on. Every try can mount the page below anew, so this can't be its state. */
let failing: { path: string; since: number; last: number } | null = null

export default function F1Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const path = usePathname()
  const [hasGivenUp, setGivenUp] = useState(false)

  useEffect(() => {
    if (hasGivenUp) return
    const now = Date.now()
    const isSame = failing?.path === path && now - failing.last < 3 * TRY_EVERY_MS
    const { since } = (failing = { path, since: isSame && failing ? failing.since : now, last: now })
    const timer = setTimeout(() => (Date.now() - since < GIVE_UP_AFTER_MS ? retry() : setGivenUp(true)), TRY_EVERY_MS)
    return () => clearTimeout(timer)
    // `error` is a new one after every try that failed, which is what starts the next wait.
  }, [error, hasGivenUp, path, retry])

  return (
    <div role="status" aria-live="polite">
      <DeadEnd
        title={hasGivenUp ? "This page didn’t load" : "Still loading F1 data"}
        text={
          hasGivenUp
            ? "The F1 data service didn’t answer. Try again in a moment."
            : "The race data is still being collected, which can take a minute or two after an update. We try again every ten seconds."
        }
      >
        <GoButton onClick={retry}>Try now</GoButton>
        <GoLink tone="quiet" href="/news">
          The last session
        </GoLink>
      </DeadEnd>
    </div>
  );
}
