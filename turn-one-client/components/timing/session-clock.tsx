"use client";

import { useEffect, useState } from "react";

import { clockText, secondsLeft } from "@/lib/timing/clock";

/** Counts a session down. Give it a new `key` when the feed sends a new figure. */
export function SessionClock({ remaining, clockUtc, isRunning }: { remaining: string; clockUtc?: string; isRunning: boolean }) {
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isRunning]);
  const left = secondsLeft(remaining, clockUtc, since, now, isRunning);
  return <span className="font-semibold text-ink">{left ? `${clockText(left)} left` : "Ended"}</span>;
}
