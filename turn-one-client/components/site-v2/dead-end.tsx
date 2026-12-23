import type { ReactNode } from "react";

import { Display, Lead } from "./ui";

/** A page that isn't there or didn't work: what happened, and where to go. */
export function DeadEnd({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <main className="gutter flex min-h-[78svh] flex-col justify-center bg-background pb-20 pt-28">
      <Display as="h1" size="scene" className="max-w-[16ch]">
        {title}
      </Display>
      <Lead className="mt-5 max-w-[52ch]">{text}</Lead>
      <div className="mt-7 flex flex-wrap gap-2.5">{children}</div>
    </main>
  );
}
