import type { ComponentProps } from "react";

import { Scene } from "@/components/rig/scene";
import { BETA_SIGNUP_HREF } from "@/lib/navigation/site-nav";
import { END, JOIN, PHONE, type Question } from "@/lib/site/shared";
import { cn } from "@/lib/utils";

import { Display, GoLink, Lead, Rows, type Row } from "./ui";

/** A part of a page with nothing drawn behind it. */
export function Plain({ className, ...rest }: ComponentProps<"section">) {
  return <section className={cn("gutter relative bg-background py-[clamp(5rem,9vw,8.75rem)]", className)} {...rest} />;
}

export interface Chapter {
  title: string;
  /** A sentence before the list, when it needs one. */
  text?: string;
  rows: Row[];
}

/** Headings, each with a ruled list. */
export function Chapters({ chapters }: { chapters: Chapter[] }) {
  return chapters.map((chapter, i) => (
    <div key={chapter.title} className={i ? "mt-20 stage:mt-24" : undefined}>
      <Display size="section">{chapter.title}</Display>
      {chapter.text ? <Lead className="mt-4 max-w-[60ch]">{chapter.text}</Lead> : null}
      <Rows className="mt-7" rows={chapter.rows} />
    </div>
  ));
}

/** Questions that open; the first one is open already. */
export function Questions({ items, className }: { items: Question[]; className?: string }) {
  return (
    <div className={cn("border-b border-[#2e2e2e]", className)}>
      {items.map((item, i) => (
        <details key={item.question} open={i === 0} className="group border-t border-[#2e2e2e]">
          <summary className="font-display flex cursor-pointer list-none justify-between gap-5 py-4 text-[clamp(1.5rem,2.1vw,1.95rem)] leading-tight tracking-normal text-bone [&::-webkit-details-marker]:hidden">
            <h3>{item.question}</h3>
            <span aria-hidden="true" className="text-lost">
              <span className="group-open:hidden">+</span>
              <span className="hidden group-open:inline">−</span>
            </span>
          </summary>
          <p className="max-w-[66ch] pb-5 pr-10 text-[#cfcfcf]">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}

export function Phone() {
  return (
    <Scene show="led" align="right">
      <Display>{PHONE.title}</Display>
      <Lead className="mt-4 stage:mt-5">{PHONE.text}</Lead>
    </Scene>
  );
}

/** The start lights and the way in. The button lights up when they go out. */
export function Ending() {
  return (
    <Scene show="lights" align="centre" className="group/lights">
      <Display>{END.title}</Display>
      <Lead className="mt-4 stage:mt-5">{END.text}</Lead>
      <GoLink
        href={BETA_SIGNUP_HREF}
        className="mt-6 transition-shadow group-data-lights-out/lights:shadow-[0_0_0_4px_var(--bone)] stage:mt-7"
      >
        {JOIN}
      </GoLink>
    </Scene>
  );
}
