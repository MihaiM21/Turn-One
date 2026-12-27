"use client";

import { useId, type ComponentProps, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A box to type in, in a panel's colours. */
export const fieldClass =
  // 16px on a phone: below that an iPhone zooms the page in on every field.
  "w-full min-w-0 max-stage:text-base rounded-key bg-panel-raised px-3 text-ink outline-ring transition-colors placeholder:text-ink-dim hover:bg-panel-active disabled:text-ink-dim disabled:hover:bg-panel-raised";

interface FieldProps {
  label: ReactNode;
  /** Under the box: what it is for, or why it can't be changed. */
  note?: ReactNode;
  /** Under the box, in place of the note: what is wrong with it. */
  problem?: string | null;
}

function Labelled({ id, label, note, problem, className, children }: FieldProps & { id: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block font-medium text-ink-mid">
        {label}
      </label>
      {children}
      {problem ? (
        <p id={`${id}-note`} role="alert" className="mt-1 leading-snug text-lost">
          {problem}
        </p>
      ) : note ? (
        <p id={`${id}-note`} className="mt-1 text-pretty leading-snug text-ink-dim">
          {note}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ label, note, problem, className, ...rest }: FieldProps & ComponentProps<"input">) {
  const id = useId();
  return (
    <Labelled id={id} label={label} note={note} problem={problem} className={className}>
      <input id={id} aria-invalid={problem ? true : undefined} aria-describedby={problem || note ? `${id}-note` : undefined} className={cn(fieldClass, "h-10 lg:h-8")} {...rest} />
    </Labelled>
  );
}

export function TextArea({ label, note, problem, className, ...rest }: FieldProps & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <Labelled id={id} label={label} note={note} problem={problem} className={className}>
      <textarea id={id} rows={3} aria-invalid={problem ? true : undefined} aria-describedby={problem || note ? `${id}-note` : undefined} className={cn(fieldClass, "py-2")} {...rest} />
    </Labelled>
  );
}

/** Finds something in a list, from the bar of its panel. */
export function SearchField({ label, className, ...rest }: { label: string } & Omit<ComponentProps<"input">, "type">) {
  return <input type="search" aria-label={label} className={cn(fieldClass, "h-9 w-[176px] stage:text-[13px] max-stage:flex-1 lg:h-7", className)} {...rest} />;
}
