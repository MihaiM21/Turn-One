import type { ReactNode } from "react";

import { groupThousands } from "@/lib/lap/format";
import { cn } from "@/lib/utils";

export interface Figure {
  name: string;
  value: number | string;
  /** A few words under the number. */
  note?: ReactNode;
}

/** Numbers next to each other. They have no colours of their own: red and green mean time in Turn One. */
export function Figures({ figures, className }: { figures: Figure[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-x-4.5 gap-y-3 px-edge pb-3.5 pt-1", className)}>
      {figures.map(({ name, value, note }) => (
        <div key={name}>
          <dt className="text-ink-dim">{name}</dt>
          <dd className="font-figures text-[1.42em] font-semibold leading-tight">{typeof value === "number" ? groupThousands(value) : value}</dd>
          {note ? <dd className="leading-snug text-ink-dim">{note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
