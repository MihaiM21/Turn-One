import type { ReactNode } from "react";

import { Breadcrumbs, type Crumb } from "@/components/f1/breadcrumbs";
import { PendingLink } from "@/components/f1/pending-link";
import { ResultsTable, ThrottleTable, TopSpeedTable } from "@/components/f1/session-tables";
import { LazyStaticPlot } from "@/components/plot/lazy-static-plot";
import { Display, GoLink, Lead, SMALL } from "@/components/site-v2/ui";
import type { PlotFetchContext } from "@/lib/plots/types";
import type { ResultRow, ThrottleRow, TopSpeedRow } from "@/lib/plots/server-fetch";
import { SESSION } from "@/lib/site/session";
import { cn } from "@/lib/utils";

interface SessionPageProps {
  crumbs: Crumb[];
  title: string;
  about: string;
  sentences: string[];
  note?: string;
  label: string;
  heading: string;
  caption: string;
  results: ResultRow[];
  topSpeeds: TopSpeedRow[];
  throttle: ThrottleRow[];
  ctx: PlotFetchContext;
  generatorHref: string;
  related: { href: string; text: string; isSibling?: boolean }[];
}

/** One session: the figures as tables, and each drawn under its table. */
export function SessionPage(props: SessionPageProps) {
  const { crumbs, title, about, sentences, note, label, heading, caption, results, topSpeeds, throttle, ctx, generatorHref, related } = props;
  return (
    <div className="gutter bg-background pb-24 pt-6 stage:pt-10">
      <Breadcrumbs crumbs={crumbs} />
      <Display as="h1" size="section" className="mt-6">
        {title}
      </Display>
      <Lead className="mt-4 max-w-[60ch]">{about}</Lead>
      {sentences.length > 0 && (
        <ul className="mt-4 max-w-[80ch] space-y-1 text-[#cfcfcf]">
          {sentences.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
      {note && <p className={cn("mt-2", SMALL)}>{note}</p>}

      <Part id="classification" title={heading} caption={caption}>
        <ResultsTable rows={results} caption={`${label}: ${heading.toLowerCase()}`} />
        <Chart>
          <LazyStaticPlot plotKey="session_results" data={results} ctx={ctx} />
        </Chart>
      </Part>

      {topSpeeds.length > 0 && (
        <Part id="top-speeds" title={SESSION.topSpeeds}>
          <TopSpeedTable rows={topSpeeds} />
          <Chart>
            <LazyStaticPlot plotKey="topspeeds" data={topSpeeds} ctx={ctx} />
          </Chart>
        </Part>
      )}

      {throttle.length > 0 && (
        <Part id="throttle" title={SESSION.throttle}>
          <ThrottleTable rows={throttle} />
          <Chart>
            <LazyStaticPlot plotKey="throttle_average" data={throttle} ctx={ctx} />
          </Chart>
        </Part>
      )}

      <div className="mt-16 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-[#2e2e2e] pt-8">
        <p className="text-[#cfcfcf]">{SESSION.explore}</p>
        <GoLink href={generatorHref} compact>
          {SESSION.generator}
        </GoLink>
      </div>

      <nav aria-label="Related sessions" className="mt-10 flex flex-wrap gap-x-7 gap-y-3 border-t border-[#2e2e2e] pt-6 text-base">
        {related.map((r) => (
          <PendingLink
            key={r.href}
            href={r.href}
            className={cn("underline decoration-[#5a5a5a] underline-offset-4 hover:text-white hover:decoration-current", r.isSibling ? "text-bone" : "text-[#a59f94]")}
          >
            {r.text}
          </PendingLink>
        ))}
      </nav>
    </div>
  );
}

function Part({ id, title, caption, children }: { id: string; title: string; caption?: string; children: ReactNode }) {
  return (
    <section className="mt-16" aria-labelledby={id}>
      <h2 id={id} className="font-display text-[clamp(1.8rem,2.6vw,2.4rem)] leading-none tracking-normal text-bone">
        {title}
      </h2>
      {caption && <p className={cn("mt-2 max-w-[80ch]", SMALL)}>{caption}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** A chart stands on the page, ruled off from the table it draws. */
function Chart({ children }: { children: ReactNode }) {
  return <div className="mt-8 min-w-0 overflow-x-auto border-t border-[#2e2e2e] pt-6">{children}</div>;
}
