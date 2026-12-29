"use client"

import { useEffect, useState } from "react"

import type { LatestSession } from "@/lib/f1/latest"

let asked: { at: number; answer: Promise<LatestSession> } | null = null
const KEEP_MS = 5 * 60_000

function ask(): Promise<LatestSession> {
  if (asked && Date.now() - asked.at < KEEP_MS) return asked.answer
  const answer = fetch("/api/f1/latest", { signal: AbortSignal.timeout(45_000) }).then((r) => (r.ok ? (r.json() as Promise<LatestSession>) : Promise.reject(new Error(`${r.status}`))))
  asked = { at: Date.now(), answer }
  // A failure isn't kept: the next page asks again.
  answer.catch(() => (asked = null))
  return answer
}

/** The newest F1 session. Undefined while it loads, null when it can't be read. */
export function useLatestSession(): LatestSession | null | undefined {
  const [latest, setLatest] = useState<LatestSession | null | undefined>(undefined)
  useEffect(() => {
    let isGone = false
    ask().then(
      (found) => !isGone && setLatest(found),
      () => !isGone && setLatest(null),
    )
    return () => {
      isGone = true
    }
  }, [])
  return latest
}
