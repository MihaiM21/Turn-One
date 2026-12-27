import type { ReactNode } from "react";

/** One of a list that opens one at a time: the browser closes the others of its `group`. */
export function Fold({ id, group, title, aside, isOpen, children }: { id?: string; isOpen?: boolean; group: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <details id={id} name={group} open={isOpen} className="group/fold scroll-mt-24 border-t border-panel-line">
      <summary className="flex min-h-11 cursor-pointer lg:min-h-10 list-none flex-wrap items-center gap-x-3 px-edge py-2 hover:bg-panel [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="size-0 flex-none border-y-4 border-l-[5px] border-y-transparent border-l-ink-dim transition-transform group-open/fold:rotate-90" />
        <span className="font-semibold">{title}</span>
        {aside ? <span className="ml-auto text-ink-dim">{aside}</span> : null}
      </summary>
      <div className="px-edge pb-3 pl-[29px] leading-snug text-ink-mid">{children}</div>
    </details>
  );
}
