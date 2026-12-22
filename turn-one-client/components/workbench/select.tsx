import { cn } from "@/lib/utils";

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
        "relative inline-flex shrink-0 items-center rounded-[3px] bg-panel-raised font-semibold text-ink transition-colors hover:bg-panel-active",
        compact ? "h-7 text-[13px] font-medium lg:h-6" : "h-[34px] text-sm lg:h-[30px]",
        className,
      )}
    >
      <span className={hideLabel ? "sr-only" : "pl-2.5 font-medium text-ink-dim"}>{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(options[e.target.selectedIndex].value)}
        className="h-full cursor-pointer appearance-none rounded-[3px] bg-transparent pl-2.5 pr-6 [&>option]:bg-panel-raised"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="pointer-events-none absolute right-2.5 size-0 translate-y-0.5 border-x-4 border-t-[5px] border-x-transparent border-t-ink-dim" />
    </label>
  );
}
