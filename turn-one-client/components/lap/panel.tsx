import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The small controls in a panel's bar. */
export const toolClass =
  "inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-[3px] px-2 text-[13px] font-medium text-ink-dim transition-colors hover:bg-panel-raised hover:text-ink aria-pressed:bg-panel-raised aria-pressed:text-ink lg:h-6";

interface PanelProps {
  title: string;
  tools?: ReactNode;
  /** The body is one drawing that fills the panel; otherwise it is text that scrolls. */
  drawing?: boolean;
  className?: string;
  children: ReactNode;
}

export function Panel({ title, tools, drawing = false, className, children }: PanelProps) {
  return (
    <section className={cn("@container flex min-h-0 min-w-0 flex-col overflow-hidden bg-background", className)}>
      <header className="flex h-[34px] flex-none items-center gap-2.5 pl-3 pr-1.5">
        <h3 className="flex-none text-sm font-semibold text-ink">{title}</h3>
        {tools ? <div className="ml-auto flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">{tools}</div> : null}
      </header>
      <div className={cn("relative min-h-0 flex-1", drawing ? "overflow-hidden" : "overflow-auto [scrollbar-color:#3a3a3a_transparent] [scrollbar-width:thin]")}>
        {children}
      </div>
    </section>
  );
}

export const drawingClass = "absolute inset-0 size-full font-figures";
