"use client";

import { useEffect, useState } from "react";

/** The time, read again every so often. Null until the page is in the browser: the server's clock and time zone aren't the reader's. */
export function useNow(everyMs = 1000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = requestAnimationFrame(tick);
    const timer = setInterval(tick, everyMs);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(timer);
    };
  }, [everyMs]);
  return now;
}
