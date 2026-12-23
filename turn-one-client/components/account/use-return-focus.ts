import { useCallback, useRef } from "react";

/** `Confirm` has no trigger of its own, so what opened it is remembered and focused when it closes. */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null);
  const remember = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null;
  }, []);
  const giveBack = useCallback(() => {
    setTimeout(() => opener.current?.focus(), 50);
  }, []);
  return { remember, giveBack };
}
