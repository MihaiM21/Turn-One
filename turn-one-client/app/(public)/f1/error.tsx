"use client"

import { useEffect, useState } from "react"

import { DeadEnd } from "@/components/site-v2/dead-end"
import { GoButton, GoLink } from "@/components/site-v2/ui"

// Most errors here are the F1 API not having answered yet: right after a deploy
// the server is still collecting the season's data (it is rate limited), and a
// page asked for in that window gives up after ~25 s. It works a moment later,
// so retry by itself a few times instead of showing a dead end.
const RETRIES = 6
const RETRY_EVERY_MS = 10_000

export default function F1Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (attempt >= RETRIES) return
    const t = setTimeout(() => {
      setAttempt((a) => a + 1)
      reset()
    }, RETRY_EVERY_MS)
    return () => clearTimeout(t)
  }, [attempt, reset])

  const retrying = attempt < RETRIES

  return (
    <div role="status" aria-live="polite">
      <DeadEnd
        title={retrying ? "Still loading F1 data" : "This page didn’t load"}
        text={
          retrying
            ? "The race data is still being collected, which can take a minute or two after an update. We try again every ten seconds."
            : "The F1 data service didn’t answer. Try again in a moment."
        }
      >
        <GoButton onClick={reset}>Try now</GoButton>
        <GoLink tone="quiet" href="/f1">
          All sessions
        </GoLink>
      </DeadEnd>
    </div>
  );
}
