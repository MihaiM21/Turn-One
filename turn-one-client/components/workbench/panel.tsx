"use client";

import { createContext, useContext, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The small controls in a panel's bar. */
export const toolClass =
  "inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-[3px] px-2 text-[13px] font-medium text-ink-dim transition-colors hover:bg-panel-raised hover:text-ink aria-pressed:bg-panel-raised aria-pressed:text-ink lg:h-6";

const CloseContext = createContext<(() => void) | undefined>(undefined);

/** Around a panel that can be closed: its bar gets a button for it. */
export function PanelFrame({ onClose, children }: { onClose?: () => void; children: ReactNode }) {
  return <CloseContext value={onClose}>{children}</CloseContext>;
}

interface PanelProps {
  title: string;
  tools?: ReactNode;
  /** The body is one drawing that fills the panel; otherwise it is text that scrolls. */
  drawing?: boolean;
  className?: string;
  children: ReactNode;
}

export function Panel({ title, tools, drawing = false, className, children }: PanelProps) {
  const onClose = useContext(CloseContext);
  return (
    <section className={cn("group/panel @container flex min-h-0 min-w-0 flex-col overflow-hidden bg-background", className)}>
      <header className="flex h-[34px] flex-none items-center gap-2.5 pl-3 pr-1.5">
        <h3 className="flex-none text-sm font-semibold text-ink">{title}</h3>
        {tools ? <div className="ml-auto flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">{tools}</div> : null}
        {onClose ? (
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={onClose}
            className={cn(
              "grid size-7 flex-none place-items-center rounded-[3px] text-ink-dim transition-[color,background-color,opacity] hover:bg-panel-raised hover:text-ink focus-visible:opacity-100 group-hover/panel:opacity-100 pointer-fine:opacity-0 lg:size-6",
              !tools && "ml-auto",
            )}
          >
            <svg viewBox="0 0 10 10" aria-hidden="true" className="size-2.5 fill-none stroke-current stroke-[1.6]">
              <path d="M1 1l8 8M9 1l-8 8" />
            </svg>
          </button>
        ) : null}
      </header>
      <div className={cn("relative min-h-0 flex-1", drawing ? "overflow-hidden" : "overflow-auto [scrollbar-color:#3a3a3a_transparent] [scrollbar-width:thin]")}>
        {children}
      </div>
    </section>
  );
}

/** In place of a panel's contents when the lap doesn't have them. */
export function PanelNote({ children }: { children: ReactNode }) {
  return <p className="max-w-[46ch] text-pretty px-3 pb-3 pt-0.5 leading-snug text-ink-mid">{children}</p>;
}

export const drawingClass = "absolute inset-0 size-full font-figures";
