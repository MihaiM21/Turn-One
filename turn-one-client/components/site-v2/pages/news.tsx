import Link from "next/link";
import type { ReactNode } from "react";

import { Sketch } from "@/components/generator/sketch";
import { Scene } from "@/components/rig/scene";
import { Plain } from "@/components/site-v2/page-parts";
import { Display, GoLink, Lead, SMALL } from "@/components/site-v2/ui";
import type { LatestSession, Standing } from "@/lib/f1/latest";
import { NEWS, newsSentences } from "@/lib/site/news";
import { cn } from "@/lib/utils";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The last session as a page: who won, how, and what it changed. */
export function NewsPage({ latest }: { latest: LatestSession }) {
  const isRace = latest.finish.length > 0;
  const winner = isRace ? latest.finish[0].code : latest.best[0].Driver;
  const speeds = latest.topSpeeds.map((t) => t.speed);
  const [low, high] = [Math.min(...speeds) - 6, Math.max(...speeds)];
  return (
    <main>
      <Scene first show="price" text={winner} hasPicture={false}>
        <Display as="h1" size="hero" className="stage:text-[clamp(3.4rem,7vw,7rem)]">
          {latest.event}
        </Display>
        <p className="over-drawing mt-4 text-title font-semibold text-bone stage:mt-5">
          {latest.session}
          {latest.start ? `, ${DATE.format(new Date(`${latest.start.slice(0, 10)}T00:00:00Z`))}` : ""}. Round {latest.round} of {latest.year}.
        </p>
        <Lead className="mt-2">{newsSentences(latest)}</Lead>
        <div className="mt-5 flex flex-wrap gap-2.5 stage:mt-7">
          <GoLink href={latest.href}>{NEWS.session}</GoLink>
          <GoLink tone="quiet" href="/generator">
            {NEWS.generator}
          </GoLink>
        </div>
      </Scene>

      <Plain>
        <div className="grid gap-x-16 gap-y-20 stage:grid-cols-2">
          <section aria-labelledby="order">
            <Display id="order" size="section">
              {isRace ? NEWS.order.race : latest.session}
            </Display>
            <ol className="mt-7 border-b border-bone/15 font-figures text-title">
              {(isRace ? latest.finish : latest.best).map((row, i) => {
                const code = "code" in row ? row.code : row.Driver;
                const gained = "code" in row && row.start !== null ? row.start - row.position : 0;
                return (
                  <Line key={code} place={i + 1} color={"color" in row ? row.color : row.Color} name={row.name} team={"team" in row ? row.team : row.Team}>
                    {"code" in row ? (
                      gained ? (
                        <span className={gained > 0 ? "text-gained" : "text-lost"} aria-label={`${Math.abs(gained)} ${gained > 0 ? "up" : "down"}`}>
                          {gained > 0 ? "▲" : "▼"} {Math.abs(gained)}
                        </span>
                      ) : (
                        <span className="text-bone-dim">–</span>
                      )
                    ) : i ? (
                      `+${row.LapTimeDelta.toFixed(3)}`
                    ) : (
                      row.LapTime
                    )}
                  </Line>
                );
              })}
            </ol>
          </section>

          <div className="space-y-20">
            {speeds.length ? (
              <section aria-labelledby="speeds">
                <Display id="speeds" size="section">
                  {NEWS.speeds}
                </Display>
                <p className={cn("mt-3", SMALL)}>{NEWS.speedsNote}</p>
                <ul className="mt-6 space-y-2.5 font-figures text-title">
                  {latest.topSpeeds.map((t) => (
                    <li key={t.team} className="grid grid-cols-[8.5em_minmax(0,1fr)_2.4em] items-center gap-3">
                      <span className="truncate text-bone-mid">{t.team}</span>
                      <span className="h-5 rounded-chip" style={{ width: `${((t.speed - low) / (high - low)) * 100}%`, background: t.color }} />
                      <span className="text-right font-semibold text-bone">{Math.round(t.speed)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {latest.teams.length ? (
              <section aria-labelledby="teams">
                <Display id="teams" size="section">
                  {NEWS.teams}
                </Display>
                <Standings rows={latest.teams} />
              </section>
            ) : null}
          </div>
        </div>
      </Plain>

      {latest.drivers.length ? (
        <Plain className="border-t border-bone/15">
          <Display size="section">{NEWS.standings}</Display>
          <div className="grid gap-x-16 stage:grid-cols-2">
            <Standings rows={latest.drivers.slice(0, 11)} />
            <Standings rows={latest.drivers.slice(11, 22)} most={latest.drivers[0].points} />
          </div>
        </Plain>
      ) : null}

      <Plain className="border-t border-bone/15">
        <Display size="section">{NEWS.draw}</Display>
        <Lead className="mt-4">{NEWS.drawText}</Lead>
        <ul className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-3 stage:gap-5">
          {NEWS.plots.map(({ key, name, isPro }) => (
            <li key={key}>
              <Link href={`/generator?plot=${key}`} className="press group/plot block rounded-lg bg-panel p-2 hover:bg-panel-raised">
                <span className="block rounded-md bg-background p-1.5">
                  <Sketch plot={key} className="block w-full opacity-85 transition-opacity group-hover/plot:opacity-100" />
                </span>
                <span className="flex items-baseline justify-between gap-2 px-1.5 pb-1 pt-3">
                  <span className="font-display text-xl leading-none tracking-normal text-bone stage:text-2xl">{name}</span>
                  {isPro ? <span className={SMALL}>Pro</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Plain>
    </main>
  );
}

function Line({ place, color, name, team, children }: { place: number; color?: string; name: string; team?: string; children: ReactNode }) {
  return (
    <li className="grid h-11 grid-cols-[1.7em_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-bone/15">
      <span className={cn("text-right", place <= 3 ? "font-semibold text-bone" : "text-bone-dim")}>{place}</span>
      <span className="flex min-w-0 items-center gap-2.5">
        <span aria-hidden="true" className="h-[1.1em] w-[3px] flex-none" style={{ background: color }} />
        <span className="truncate font-semibold text-bone">{name}</span>
        {team ? <span className="hidden truncate text-base text-bone-dim sm:inline">{team}</span> : null}
      </span>
      <span className="text-bone-mid">{children}</span>
    </li>
  );
}

function Standings({ rows, most = rows[0]?.points ?? 1 }: { rows: Standing[]; most?: number }) {
  return (
    <ol className="mt-7 border-b border-bone/15 font-figures text-title">
      {rows.map((r) => (
        <li key={r.name} className="relative grid h-11 grid-cols-[1.7em_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-bone/15">
          <span aria-hidden="true" className="absolute inset-y-0 left-0 opacity-15" style={{ width: `${(r.points / Math.max(1, most)) * 100}%`, background: r.color }} />
          <span className="relative text-right text-bone-dim">{r.position}</span>
          <span className="relative flex min-w-0 items-center gap-2.5">
            <span aria-hidden="true" className="h-[1.1em] w-[3px] flex-none" style={{ background: r.color }} />
            <span className="truncate font-semibold text-bone">{r.name}</span>
            {r.team ? <span className="hidden truncate text-base text-bone-dim sm:inline">{r.team}</span> : null}
          </span>
          <span className="relative pr-2 font-semibold text-bone">{r.points}</span>
        </li>
      ))}
    </ol>
  );
}
