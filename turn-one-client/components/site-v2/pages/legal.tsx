import type { ReactNode } from "react";

import { Display, Lead, SMALL } from "@/components/site-v2/ui";
import { cn } from "@/lib/utils";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

interface LegalPageProps {
  title: string;
  intro: ReactNode;
  effective: string;
  updated: string;
  version: string;
  sections: LegalSection[];
}

/** How the plain elements in a section look, so the text itself carries no styling. */
const TEXT = cn(
  "space-y-4 leading-relaxed text-[#cfcfcf]",
  "[&_a]:text-bone [&_a]:underline [&_a]:underline-offset-4 [&_a:hover]:text-white",
  "[&_button]:text-bone [&_button]:underline [&_button]:underline-offset-4 [&_button:hover]:text-white",
  "[&_h3]:pt-3 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-bone",
  "[&_strong]:font-semibold [&_strong]:text-white",
  "[&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6 [&_ul]:marker:text-[#8f8f8f]",
  "[&_[data-note]]:border-l-2 [&_[data-note]]:border-bone/40 [&_[data-note]]:pl-4 [&_[data-note]]:text-white",
  "[&_[data-note]_p]:text-[1em] [&_[data-note]_p]:text-white",
  // Warranty and liability terms have to stand out from the rest.
  "[&_[data-caps]]:text-[0.9em] [&_[data-caps]]:uppercase",
);

/** Privacy, terms and cookies: the sections as links, and the text. */
export function LegalPage({ title, intro, effective, updated, version, sections }: LegalPageProps) {
  return (
    <main className="gutter bg-background pb-24 pt-[calc(72px+2.5rem)]">
      <header>
        <Display as="h1" size="section">
          {title}
        </Display>
        <Lead className="mt-4 max-w-[60ch]">{intro}</Lead>
        <p className={cn("mt-4 flex flex-wrap gap-x-6 gap-y-1", SMALL)}>
          <span>Effective: {effective}</span>
          <span>Last Updated: {updated}</span>
          <span>{version}</span>
        </p>
      </header>

      <div className="mt-12 grid gap-y-12 stage:grid-cols-[15rem_minmax(0,1fr)] stage:items-start stage:gap-x-16">
        <nav aria-label="Sections" className="stage:sticky stage:top-[88px] stage:max-h-[calc(100svh-104px)] stage:overflow-y-auto">
          <ol className="border-y border-[#2e2e2e] py-2 text-[15px] leading-snug">
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="block py-1.5 text-[#b4aea3] underline-offset-4 hover:text-white hover:underline">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="max-w-[70ch]">
          {sections.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="mb-12 scroll-mt-24">
              <h2 id={`${section.id}-title`} className="font-display mb-4 text-[clamp(1.6rem,2.3vw,2rem)] leading-none tracking-normal text-bone">
                {section.title}
              </h2>
              <div className={TEXT}>{section.body}</div>
            </section>
          ))}
          <p className={cn("flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-[#2e2e2e] pt-5", SMALL)}>
            <span>Last Updated: {updated}</span>
            <span>Turn One · {version}</span>
          </p>
        </div>
      </div>
    </main>
  );
}
