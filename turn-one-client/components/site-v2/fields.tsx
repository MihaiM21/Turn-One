"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md bg-panel/90 px-3.5 text-base font-normal text-white ring-1 ring-inset ring-white/10 placeholder:text-bone-dim focus:outline-2 focus:outline-offset-1 focus:outline-bone";

/** A labelled box to type in. */
export function Field({ label, className, ...rest }: { label: string } & ComponentProps<"input">) {
  return (
    <label className={cn("over-drawing grid gap-1.5 text-base font-semibold text-bone", className)}>
      {label}
      <input className={cn(control, "h-[50px]")} {...rest} />
    </label>
  );
}

export function LongField({ label, className, ...rest }: { label: string } & ComponentProps<"textarea">) {
  return (
    <label className={cn("over-drawing grid gap-1.5 text-base font-semibold text-bone", className)}>
      {label}
      <textarea className={cn(control, "py-3")} {...rest} />
    </label>
  );
}

/** A password, with a button to read what was typed. That makes typing it twice unnecessary. */
export function PasswordField({ label, aside, className, ...rest }: { label: string; aside?: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  const [isShown, setShown] = useState(false);
  const id = useId();
  return (
    <div className={cn("over-drawing grid gap-1.5 text-base font-semibold text-bone", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      <div className="relative">
        <input id={id} type={isShown ? "text" : "password"} className={cn(control, "h-[50px] pr-16")} {...rest} />
        <button
          type="button"
          aria-pressed={isShown}
          aria-label="Show password"
          onClick={() => setShown(!isShown)}
          className="absolute inset-y-0 right-0 rounded-md px-3.5 text-body font-medium text-bone-dim hover:text-white"
        >
          {isShown ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

interface ChoiceProps<T extends string> {
  legend: string;
  options: { value: T; label: string }[];
}

/** Any number of a few things. */
export function PickMany<T extends string>({ legend, options, picked, onChange }: ChoiceProps<T> & { picked: T[]; onChange: (picked: T[]) => void }) {
  return (
    <fieldset>
      <legend className="over-drawing mb-1 text-base font-semibold text-bone">{legend}</legend>
      {options.map(({ value, label }) => (
        <label key={value} className="over-drawing flex min-h-11 cursor-pointer lg:min-h-10 items-center gap-3 text-title hover:text-white">
          <input
            type="checkbox"
            checked={picked.includes(value)}
            onChange={(e) => onChange(options.map((o) => o.value).filter((v) => (v === value ? e.target.checked : picked.includes(v))))}
            className="size-5 flex-none accent-crimson"
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

/** One of a few things, side by side. */
export function PickOne<T extends string>({ legend, options, picked, onChange }: ChoiceProps<T> & { picked: T; onChange: (picked: T) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="over-drawing mb-1.5 text-base font-semibold text-bone">{legend}</legend>
      <div className="inline-flex rounded-md bg-panel/90 p-1 ring-1 ring-inset ring-white/10">
        {options.map(({ value, label }) => (
          <label
            key={value}
            className="flex h-11 min-w-16 cursor-pointer items-center justify-center rounded px-3.5 lg:h-10 text-base font-medium text-bone-mid transition-colors hover:text-white has-checked:bg-bone has-checked:text-background has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-bone"
          >
            <input type="radio" name={name} value={value} checked={picked === value} onChange={() => onChange(value)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
