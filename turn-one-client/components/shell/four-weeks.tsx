import { lastFourWeeks } from "@/lib/simracing/four-weeks";
import { cn } from "@/lib/utils";

import { barRule } from "./bar";
import { useShell } from "./shell-context";

/** Home's side of the bar: how much you have driven, a bar for each of the last 28 days. */
export function FourWeeks() {
  const { all } = useShell().sessions;
  const weeks = all ? lastFourWeeks(all, new Date()) : null;
  if (!weeks) return null;
  const most = Math.max(...weeks.days);
  const text = `${weeks.total} ${weeks.total === 1 ? "lap" : "laps"} in the last 4 weeks`;
  return (
    // The sentence is left to the drawing's label when the bar has no room for it.
    <div className="@container hidden min-w-0 flex-1 items-center min-[1280px]:flex">
      <span aria-hidden="true" className={cn(barRule, "mr-2 ml-1")} />
      <div role="img" aria-label={text} className="flex min-w-0 items-center gap-2">
        <span className="flex h-5 flex-none items-end gap-0.5">
          {weeks.days.map((laps, i) => (
            <span
              key={i}
              className={cn("w-1", !laps ? "bg-[var(--bar-tick)]" : i === weeks.days.length - 1 ? "bg-ink" : "bg-ink-mid")}
              style={{ height: laps ? Math.max(3, Math.round((laps / most) * 20)) : 2 }}
            />
          ))}
        </span>
        <span className="hidden whitespace-nowrap text-[13px] font-medium text-ink-mid @[332px]:inline">{text}</span>
      </div>
    </div>
  );
}
