import type { ReactNode } from "react";

import { Scene } from "@/components/rig/scene";
import { Display, Lead } from "@/components/site-v2/ui";
import type { ViewName } from "@/lib/rig/views";

/** A page around an account: a scene, a few words and one thing to do. */
export function AuthScene({ show, title, text, children }: { show: ViewName; title: string; text?: string; children?: ReactNode }) {
  return (
    <main>
      {/* A form can be taller than a phone: the page scrolls, and the drawing keeps the top of it. */}
      <Scene first show={show} className="max-stage:pt-[36svh]">
        <Display as="h1" size="hero" className="stage:text-[clamp(3.6rem,7.2vw,7.2rem)]">
          {title}
        </Display>
        {text ? <Lead className="mt-4 stage:mt-5">{text}</Lead> : null}
        <div className="mt-6 w-full max-w-[400px]">{children}</div>
      </Scene>
    </main>
  );
}

export const quietLink = "font-semibold text-bone underline underline-offset-4 hover:text-white";

/** What went wrong or right with a form, read out when it changes. */
export function FormNote({ problem, note }: { problem?: string | null; note?: string | null }) {
  return (
    <p role="status" className="min-h-6 text-base">
      {problem ? <span className="text-lost">{problem}</span> : (note ?? null)}
    </p>
  );
}
