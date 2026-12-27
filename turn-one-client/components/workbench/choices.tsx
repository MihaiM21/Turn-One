import type { ReactNode } from "react";

import { groupThousands } from "@/lib/lap/format";
import { cn } from "@/lib/utils";

import { buttonClass } from "./button";
import { toolClass } from "./panel";

interface ChoicesProps {
  label: string;
  /** An answer in a form: every choice looks like something to press, not only the one you took. */
  isAnswer?: boolean;
  className?: string;
  children: ReactNode;
}

/** One of a few, such as which rows a table shows. */
export function Choices({ label, isAnswer = false, className, children }: ChoicesProps) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-1 px-edge pb-2.5", isAnswer && "gap-1.5 *:h-11 *:bg-panel-raised *:hover:bg-panel-active lg:*:h-8", className)}>
      {children}
    </div>
  );
}

export function Choice({ isOn, onClick, name, number }: { isOn: boolean; onClick: () => void; name: string; number?: number }) {
  return (
    <button type="button" aria-pressed={isOn} onClick={onClick} className={cn(toolClass, "gap-1.5 text-ink-mid aria-pressed:bg-panel-active aria-pressed:font-semibold")}>
      {name}
      {number === undefined ? null : <span className={number ? "text-ink" : "text-ink-dim"}>{groupThousands(number)}</span>}
    </button>
  );
}

interface PagesProps {
  /** What is counted: "laps". */
  of: string;
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}

/** Under a table that comes in parts. */
export function Pages({ of, page, pageSize, total, onPage }: PagesProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = (page - 1) * pageSize + 1;
  return (
    <nav aria-label={`Pages of ${of}`} className="flex items-center justify-between gap-3 border-t border-panel-line px-edge py-2">
      <p className="text-ink-dim">
        {groupThousands(first)}–{groupThousands(Math.min(total, first + pageSize - 1))} of {groupThousands(total)}
      </p>
      {pages > 1 ? (
        <div className="flex gap-1.5">
          <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={buttonClass}>
            Previous
          </button>
          <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className={buttonClass}>
            Next
          </button>
        </div>
      ) : null}
    </nav>
  );
}
