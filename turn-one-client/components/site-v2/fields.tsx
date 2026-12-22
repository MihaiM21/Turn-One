import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md bg-[#161616]/90 px-3.5 text-base font-normal text-white ring-1 ring-inset ring-white/10 placeholder:text-[#8f8f8f] focus:outline-2 focus:outline-offset-1 focus:outline-bone";

/** A labelled box to type in. */
export function Field({ label, className, ...rest }: { label: string } & ComponentProps<"input">) {
  return (
    <label className={cn("grid gap-1.5 text-base font-semibold text-bone", className)}>
      {label}
      <input className={cn(control, "h-[50px]")} {...rest} />
    </label>
  );
}

export function LongField({ label, className, ...rest }: { label: string } & ComponentProps<"textarea">) {
  return (
    <label className={cn("grid gap-1.5 text-base font-semibold text-bone", className)}>
      {label}
      <textarea className={cn(control, "py-3")} {...rest} />
    </label>
  );
}
