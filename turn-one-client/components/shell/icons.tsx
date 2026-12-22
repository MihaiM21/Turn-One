import type { ReactNode } from "react";

import type { SectionId } from "@/lib/navigation/app-nav";
import { cn } from "@/lib/utils";

/** Drawn for the menu on a 16 px grid. */
const DRAWINGS: Record<SectionId | "search" | "bell" | "more" | "close" | "out", ReactNode> = {
  home: <path d="M2 7.5L8 2l6 5.5V14h-4v-4H6v4H2z" />,
  laps: (
    <>
      <circle cx="8" cy="9" r="5.2" />
      <path d="M8 9V6M6.4 1.6h3.2" />
    </>
  ),
  live: <path d="M1 8h3l2-5 4 10 2-5h3" />,
  leaderboards: <path d="M2 14V9h4v5M6 14V3h4v11M10 14V7h4v7" />,
  archive: <path d="M1.5 2.5h13V6h-13zM2.5 6v8h11V6M6 8.7h4" />,
  overlays: <path d="M1.5 2.5h13v9h-13zM5 14.5h6M3.8 9.3h4" />,
  rewards: <path d="M2.5 7h11v7h-11zM1.5 4.5h13V7h-13zM8 4.5V14M8 4.5C5 4.5 4 1.8 6 1.8s2 2.7 2 2.7 0-2.7 2-2.7 1 2.7-2 2.7" />,
  link: <path d="M5 1.5v4M11 1.5v4M3 5.5h10V8A5 5 0 013 8zM8 13v2" />,
  you: (
    <>
      <circle cx="8" cy="5" r="3" />
      <path d="M2 14.5c.5-4 3-5 6-5s5.5 1 6 5" />
    </>
  ),
  settings: (
    <>
      <path d="M2 4.5h7M13 4.5h1M2 11.5h1M7 11.5h7" />
      <circle cx="11" cy="4.5" r="1.9" />
      <circle cx="5" cy="11.5" r="1.9" />
    </>
  ),
  admin: <path d="M8 1.5l5.5 2v4c0 3.5-2.3 5.9-5.5 7-3.2-1.1-5.5-3.5-5.5-7v-4z" />,
  search: (
    <>
      <circle cx="6.8" cy="6.8" r="4.6" />
      <path d="M10.2 10.2l4 4" />
    </>
  ),
  bell: <path d="M3.5 11.5V7a4.5 4.5 0 019 0v4.5M2 11.5h12M6.5 14h3" />,
  more: <path d="M2 4h12M2 8h12M2 12h12" />,
  close: <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />,
  out: <path d="M9.5 2.5h-7v11h7M6.5 8h8M11.5 5l3 3-3 3" />,
};

export function Icon({ name, className }: { name: keyof typeof DRAWINGS; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("size-4 flex-none fill-none stroke-current stroke-[1.6]", className)}>
      {DRAWINGS[name]}
    </svg>
  );
}
