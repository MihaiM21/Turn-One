import { timeLeft, twoDigits } from "@/lib/f1/calendar";
import { cn } from "@/lib/utils";

/** Days, hours, minutes and seconds until a moment, as on a pit board. */
export function TimeLeft({ to, now, isLarge = false }: { to: Date; now: Date | null; isLarge?: boolean }) {
  const left = now && timeLeft(to, now);
  const parts: [string, string][] = left
    ? [...(left.days ? [[String(left.days), left.days === 1 ? "day" : "days"] as [string, string]] : []), [twoDigits(left.hours), "h"], [twoDigits(left.minutes), "min"], [twoDigits(left.seconds), "s"]]
    : [["–", "days"], ["–", "h"], ["–", "min"], ["–", "s"]];
  return (
    <p role="timer" className={cn("flex flex-wrap items-baseline font-figures font-semibold leading-none tabular-nums", isLarge ? "gap-x-3.5 gap-y-2 stage:gap-x-5" : "gap-x-3.5 gap-y-1")}>
      {parts.map(([value, unit]) => (
        <span key={unit} className="whitespace-nowrap">
          <span className={isLarge ? "text-4xl text-bone stage:text-6xl" : "text-figure text-ink"}>{value}</span>
          <span className={cn("ml-1.5 font-medium", isLarge ? "text-body text-bone-mid stage:text-title" : "text-body text-ink-dim")}>{unit}</span>
        </span>
      ))}
    </p>
  );
}
