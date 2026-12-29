"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A panel an address can point at: brought into view and focused. */
export function JumpTarget({ isWanted, children }: { isWanted: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = ref.current;
    if (!isWanted || !target) return;
    const show = () => target.scrollIntoView({ block: "nearest" });
    const showAtTop = () => target.scrollIntoView({ block: "start" });
    const go = window.matchMedia("(min-width: 1024px)").matches ? show : showAtTop;
    go();
    target.focus({ preventScroll: true });
    // The panels above are still filling in and push this one down, until the driver takes over.
    const watcher = new ResizeObserver(go);
    watcher.observe(target.closest("[data-desk]") ?? document.body);
    const stop = () => watcher.disconnect();
    const events = ["pointerdown", "wheel", "keydown", "touchstart"] as const;
    events.forEach((name) => window.addEventListener(name, stop, { once: true, passive: true }));
    const timer = setTimeout(stop, 8000);
    return () => {
      stop();
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, stop));
    };
  }, [isWanted]);

  return (
    <div ref={ref} tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 scroll-mt-[var(--bar)] flex-col outline-ring focus-visible:outline-2 focus-visible:-outline-offset-2">
      {children}
    </div>
  );
}
