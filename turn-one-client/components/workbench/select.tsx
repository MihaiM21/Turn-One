import { cn } from "@/lib/utils";

import { keyClass } from "./button";

interface SelectProps<T extends string | number> {
  label: string;
  /** The label is only read out: what is picked says enough. */
  hideLabel?: boolean;
  compact?: boolean;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** The browser's own list, in a panel's colours. */
export function Select<T extends string | number>({ label, hideLabel = false, compact = false, value, options, onChange, className }: SelectProps<T>) {
  return (
    <label
      className={cn(
        `relative inline-flex shrink-0 items-center rounded-key font-semibold text-ink ${keyClass}`,
        compact ? "h-9 text-[13px] font-medium lg:h-[var(--tool,28px)]" : "h-10 text-sm lg:h-8",
        className,
      )}
    >
      <span className={hideLabel ? "sr-only" : "pl-3 font-medium text-ink-dim"}>{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(options[e.target.selectedIndex].value)}
        className="h-full w-full cursor-pointer appearance-none rounded-key bg-transparent pl-3 pr-7 pt-px [&>option]:bg-panel-raised"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg viewBox="0 0 10 10" aria-hidden="true" className="pointer-events-none absolute right-2.5 size-2.5 fill-none stroke-ink-mid stroke-[1.6]">
        <path d="M1.5 3.5L5 7l3.5-3.5" />
      </svg>
    </label>
  );
}
