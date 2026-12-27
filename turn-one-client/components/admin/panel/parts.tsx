"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { buttonClass, linkClass } from "@/components/workbench/button";
import { SearchField } from "@/components/workbench/field";
import { useIsWide } from "@/hooks/use-is-wide";
import { problemText } from "@/lib/admin/laps";
import { cn } from "@/lib/utils";

/** Asks a moment after you stop typing. */
export function Search({ label, placeholder, value, onSearch }: { label: string; placeholder: string; value: string; onSearch: (search: string) => void }) {
  const [typed, setTyped] = useState(value);
  const [seen, setSeen] = useState(value);
  // The address can change without this field.
  if (value !== seen) {
    setSeen(value);
    if (value !== typed.trim()) setTyped(value);
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <SearchField
      className="max-stage:basis-[160px]"
      label={label}
      placeholder={placeholder}
      value={typed}
      onChange={(e) => {
        const next = e.target.value;
        setTyped(next);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => onSearch(next.trim()), 300);
      }}
    />
  );
}

/** Something didn't load: what, why, and another go. */
export function LoadProblem({ error, otherwise, onRetry }: { error: unknown; otherwise: string; onRetry: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="px-edge pb-3">
      <p className="leading-snug text-lost">{problemText(error, otherwise)}</p>
      <button type="button" onClick={onRetry} className={cn(buttonClass, "mt-2")}>
        Try again
      </button>
    </div>
  );
}

export interface Outcome {
  text: string;
  isProblem?: boolean;
}

/** What an action did, said where it was asked for. */
export function OutcomeLine({ outcome, className }: { outcome: Outcome | null; className?: string }) {
  if (!outcome) return null;
  return (
    <p role={outcome.isProblem ? "alert" : "status"} className={cn("px-edge pb-2 leading-snug", outcome.isProblem ? "text-lost" : "text-ink", className)}>
      {outcome.text}
    </p>
  );
}

export function Facts({ facts, className }: { facts: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("font-figures", className)}>
      {facts.map(([name, value]) => (
        <div key={name} className="flex gap-3 py-[1px] leading-snug">
          <dt className="w-[7.2em] flex-none text-ink-dim">{name}</dt>
          <dd className="min-w-0 text-ink [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The quiet way to the dialog that asks before deleting. */
export function DeleteLink({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={cn(linkClass, "mt-4 block font-medium text-ink-dim")}>
      {children}
    </button>
  );
}

/** On a phone a details panel is far below the row that was picked: go to it. */
export function useShowOnPhone(picked: string | null, isReady: boolean) {
  const isWide = useIsWide();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isWide && picked && isReady) top.current?.scrollIntoView({ block: "start" });
  }, [picked, isWide, isReady]);
  return top;
}
