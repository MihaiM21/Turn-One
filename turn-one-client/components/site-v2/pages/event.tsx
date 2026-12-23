import { Breadcrumbs, type Crumb } from "@/components/f1/breadcrumbs";
import { PendingLink } from "@/components/f1/pending-link";
import { Display, Lead, SMALL } from "@/components/site-v2/ui";
import type { SeasonEvent, SeasonSession } from "@/lib/f1/catalog";
import { driverName } from "@/lib/f1/driver-names";
import { sessionPath } from "@/lib/f1/session-manifest";
import { EVENT } from "@/lib/site/event";
import { cn } from "@/lib/utils";

interface EventPageProps {
  year: string;
  event: SeasonEvent["event"];
  sessions: SeasonSession[];
  crumbs: Crumb[];
  date: string | null;
}

/** One race weekend: its sessions, and who was fastest in each. */
export function EventPage({ year, event, sessions, crumbs, date }: EventPageProps) {
  return (
    <div className="gutter bg-background pb-24 pt-6 stage:pt-10">
      <Breadcrumbs crumbs={crumbs} />
      <Display as="h1" size="section" className="mt-6">
        {event.name} {year} — Results &amp; Telemetry
      </Display>
      <Lead className="mt-4 max-w-[60ch]">
        Round {event.round} · {event.location}, {event.country}
        {date ? ` · ${date}` : ""}
      </Lead>
      {event.note && <p className={cn("mt-2", SMALL)}>{event.note}</p>}

      <ul className="mt-10 border-t border-[#2e2e2e]">
        {sessions.map((s) => {
          const top = s.results?.[0];
          const isFinal = s.status === "final";
          return (
            <li key={s.slug} className="grid items-baseline gap-x-9 gap-y-1.5 border-b border-[#2e2e2e] py-4 stage:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
              <h2 className={cn("font-display text-[clamp(1.3rem,2.1vw,2rem)] leading-none tracking-normal", isFinal ? "text-bone" : "text-[#8f8f8f]")}>
                {isFinal ? (
                  <PendingLink href={sessionPath(year, event.slug, s.slug)} className="underline-offset-4 hover:underline">
                    {event.name} {year} {s.name}
                  </PendingLink>
                ) : (
                  s.name
                )}
              </h2>
              {isFinal ? (
                <>
                  <p className="text-[#cfcfcf]">{top ? `${EVENT.fastest}: ${driverName(top.Driver)}, ${top.LapTime}` : null}</p>
                  <p className={SMALL}>{EVENT.has} →</p>
                </>
              ) : (
                <p className={cn("stage:col-span-2", SMALL)}>{EVENT.waiting}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
