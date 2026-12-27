import Link from "next/link";
import type { ReactNode } from "react";

import { SETUP_STEPS } from "@/components/turn-one-link/setup-content";
import { buttonClass, linkClass, mainButtonClass } from "@/components/workbench/button";
import { DOCS, DOCS_KEYS, DOCS_LEVELS, DOCS_PAGES, type DocsRow } from "@/lib/docs";
import { LINK_QUESTIONS } from "@/lib/site/link";
import { SOCIAL_LINKS } from "@/lib/social-links";
import { LEVELS } from "@/lib/workbench/levels";

const row = "border-t border-panel-line py-3 last:border-b";

function Section({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="mt-11">
      <h2 className="text-xl font-semibold text-ink">{title}</h2>
      {text ? <p className="mt-1 text-pretty text-ink-mid">{text}</p> : null}
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

/** Names on the left, what they are on the right. */
function Rows({ rows }: { rows: DocsRow[] }) {
  return (
    <dl>
      {rows.map(({ name, text, href }) => (
        <div key={name} className={`${row} grid gap-x-6 gap-y-0.5 sm:grid-cols-[150px_minmax(0,1fr)]`}>
          <dt className="font-semibold text-ink">
            {href ? (
              <Link href={href} className={`${linkClass} inline-flex min-h-6 items-center max-lg:min-h-11`}>
                {name}
              </Link>
            ) : (
              name
            )}
          </dt>
          <dd className="text-pretty text-ink-mid">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** How to get a first lap, what is where, and what to do when something isn't right. */
export function DocsPage() {
  return (
    <div className="screen m-[var(--desk-gap)] px-4 pb-6 pt-6 text-body font-medium leading-snug sm:px-6 lg:px-8 lg:pt-8">
      <div className="max-w-[760px]">
      <h1 className="text-2xl font-semibold tracking-[-0.01em] text-ink lg:text-3xl">{DOCS.title}</h1>
      <p className="mt-1.5 text-pretty text-ink-mid">{DOCS.text}</p>

      <Section title="Your first lap">
        <ol>
          {SETUP_STEPS.map((step, i) => (
            <li key={step.title} className={`${row} grid grid-cols-[28px_minmax(0,1fr)]`}>
              <span className="font-figures text-title font-semibold text-ink-dim">{i + 1}</span>
              <div>
                <h3 className="font-semibold text-ink">{step.title}</h3>
                <p className="mt-0.5 text-pretty text-ink-mid">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Link href="/simracing/download" className={mainButtonClass}>
            Get Turn One Link
          </Link>
          <Link href="/simracing/sessions/sample" className={buttonClass}>
            Look at a sample lap
          </Link>
        </div>
      </Section>

      <Section title="What is where">
        <Rows rows={DOCS_PAGES} />
      </Section>

      <Section title="Four levels" text={DOCS_LEVELS}>
        <Rows rows={LEVELS.map(({ name, description }) => ({ name, text: description }))} />
      </Section>

      <Section title="From the keyboard">
        <Rows rows={DOCS_KEYS} />
      </Section>

      <Section title="When something isn’t right">
        {LINK_QUESTIONS.map(({ question, answer }) => (
          <details key={question} className={`${row} group`}>
            <summary className="flex cursor-pointer list-none justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
              {question}
              <span aria-hidden="true" className="text-ink-dim">
                <span className="group-open:hidden">+</span>
                <span className="hidden group-open:inline">−</span>
              </span>
            </summary>
            <p className="mt-1.5 text-pretty pr-8 text-ink-mid">{answer}</p>
          </details>
        ))}
        <p className="mt-4 text-ink-mid">
          Not in here?{" "}
          <Link href="/contact" className={linkClass}>
            Write to us
          </Link>
          , or look at{" "}
          <a href={SOCIAL_LINKS.youtube} target="_blank" rel="noreferrer" className={linkClass}>
            our videos
          </a>
          .
        </p>
      </Section>
      </div>
    </div>
  );
}
