import { useEffect } from "react";

import { useLatest } from "@/hooks/use-latest";

const CHANGED = "turn-one:inbox-changed";

/** Something was read: the number on the bell is out of date. */
export const notifyInboxChanged = () => void window.dispatchEvent(new Event(CHANGED));

export function useInboxRefresh(refresh: () => void) {
  const latest = useLatest(refresh);
  useEffect(() => {
    const listen = () => latest.current();
    window.addEventListener(CHANGED, listen);
    return () => window.removeEventListener(CHANGED, listen);
  }, [latest]);
}
