import { SampleLapTool } from "@/components/home/sample-lap-tool";
import { AnatomyTour } from "@/components/rig/anatomy-tour";
import { PauseMotion } from "@/components/rig/pause-motion";
import styles from "@/components/rig/rig.module.css";
import { Flight, LapLabel, Readouts, Scene } from "@/components/rig/scene";
import { SceneList } from "@/components/rig/scene-list";
import { JsonLd } from "@/components/seo/json-ld";
import { Ending, Phone, Plain, Questions } from "@/components/site-v2/page-parts";
import { ScrollLink } from "@/components/site-v2/scroll-link";
import { Channels, Display, GoLink, Lead, Rows, SMALL } from "@/components/site-v2/ui";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import { LAP } from "@/lib/lap/sample";
import { BETA_SIGNUP_HREF } from "@/lib/navigation/site-nav";
import { SITE_CONFIG } from "@/lib/seo";
import { getFeaturedBoard } from "@/lib/server/featured-board";
import { simLabel } from "@/lib/simracing/sims";
import { towerRows } from "@/lib/site/board";
import {
  APART_TITLE,
  BOARD,
  FAQ,
  HERO,
  LOSSES,
  PARTS_SCENES,
  SAMPLE_BOARD,
  TOGETHER,
  TOOL,
  WHY,
  WORST,
} from "@/lib/site/home";
import { faqJsonLd, softwareJsonLd } from "@/lib/site/json-ld";
import { JOIN, MAKE, WORKS_WITH } from "@/lib/site/shared";
import { socialImage } from "@/lib/site/social";
import { cn } from "@/lib/utils";

const APART = "apart";

/** Home: a car on a real lap, taken apart and put back together, and then the lap itself. */
export async function HomePage() {
  return (
    <main>
      <JsonLd data={[softwareJsonLd({ url: SITE_CONFIG.url, image: socialImage("/"), description: HERO.text }), faqJsonLd(FAQ.items)]} />
      <Opening />
      <Apart />
      <TheLap />
      <TheTool />
      <Phone />
      <NextPlace />
      <Scene show={MAKE.items[0].scene}>
        <Display>{MAKE.title}</Display>
        <SceneList items={MAKE.items} />
      </Scene>
      <Plain>
        <Display size="section">{WORKS_WITH.title}</Display>
        <Rows className="mt-7" rows={WORKS_WITH.rows} />
        <Display size="section" className="mt-20">
          {FAQ.title}
        </Display>
        <Questions className="mt-7" items={FAQ.items} />
      </Plain>
      <Ending />
    </main>
  );
}

function Opening() {
  return (
    <Scene
      first
      show="drive"
      aside={
        <>
          <Readouts className="stage:absolute stage:bottom-10 stage:right-[max(1.25rem,calc((100%-77.5rem)/2))]" />
          <div className="mt-4 stage:absolute stage:bottom-10 stage:left-[max(1.25rem,calc((100%-77.5rem)/2))] stage:mt-0">
            <p className={cn(SMALL, "max-w-[34ch]")}>{HERO.note}</p>
            <PauseMotion className={cn(SMALL, "mt-1 min-h-6 underline underline-offset-4 hover:text-white")} />
          </div>
        </>
      }
    >
      <Display as="h1" size="hero">
        {HERO.title}
      </Display>
      <Lead className="mt-4 stage:mt-5">{HERO.text}</Lead>
      <div className="mt-5 flex flex-wrap gap-2.5 stage:mt-7">
        <GoLink href={BETA_SIGNUP_HREF}>{JOIN}</GoLink>
        <ScrollLink to={APART}>{HERO.apart}</ScrollLink>
      </div>
    </Scene>
  );
}

function Apart() {
  return (
    <>
      <Scene id={APART} show="plate" align="bottom">
        <div className="grid items-end gap-x-15 gap-y-4 stage:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Display>{APART_TITLE}</Display>
          <AnatomyTour />
        </div>
      </Scene>
      {PARTS_SCENES.map((scene) => (
        <Scene key={scene.view} show={scene.view}>
          <Display>{scene.title}</Display>
          <Channels className="mt-5 stage:mt-6" channels={scene.channels} />
        </Scene>
      ))}
      <Scene show="side" align="centre">
        <Display>{TOGETHER.title}</Display>
        <Lead className="mt-4 stage:mt-5">{TOGETHER.text}</Lead>
      </Scene>
    </>
  );
}

function TheLap() {
  const { corner } = WORST;
  return (
    <>
      <Scene
        show="lap"
        aside={LOSSES.labels.map(({ corner: c, offset }) => (
          <LapLabel key={c.name} sample={c.apexM / LAP.stepM} offset={offset}>
            {c.name} <span className="ml-1 text-lost">{formatSigned(c.lossS)}</span>
          </LapLabel>
        ))}
      >
        <Display>{LOSSES.title}</Display>
        <Lead className="mt-4 stage:mt-5">{LOSSES.text}</Lead>
      </Scene>
      <Flight>
        <Scene show="wall">
          <Display>{WHY.title}</Display>
          <Lead className="mt-4 stage:mt-5">{WHY.text}</Lead>
        </Scene>
        <Scene show="wall">
          <Display>{WORST.title}</Display>
          <dl className="font-display mt-4 grid gap-3 text-[clamp(4.6rem,10.5vw,10.5rem)] leading-[0.82] tracking-[-0.01em] stage:mt-6">
            <BigSpeed value={corner.minSpeed} label="km/h, this lap" />
            <BigSpeed value={corner.refMinSpeed} label="km/h, best lap" className="text-best-text" />
          </dl>
          <Lead className="mt-4 stage:mt-5">{WORST.text}</Lead>
        </Scene>
      </Flight>
    </>
  );
}

function BigSpeed({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <div className={cn("flex items-baseline gap-[0.12em]", className)}>
      <dt className="order-last text-[0.3em] font-semibold normal-case tracking-normal text-[#a8a8a8]">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function TheTool() {
  return (
    <Plain id="tool">
      <div className="mb-8 grid items-end gap-x-15 gap-y-5 stage:mb-11 stage:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Display>{TOOL.title}</Display>
        <Lead className="max-w-[52ch] stage:mb-1.5">{TOOL.text}</Lead>
      </div>
      <SampleLapTool {...TOOL.lap} />
    </Plain>
  );
}

/** Real rows as soon as a board has laps; until then samples, and the page says so. */
async function NextPlace() {
  const featured = await getFeaturedBoard(4);
  const rows = featured
    ? featured.board.entries.slice(0, 4).map((e) => ({ rank: e.rank, driver: e.driver, timeMs: e.lapTimeMs }))
    : SAMPLE_BOARD;
  return (
    <Scene show="tower" rows={towerRows(rows)} hasPicture={!featured}>
      <Display>{BOARD.title}</Display>
      <Lead className="mt-4 stage:mt-5">{BOARD.text}</Lead>
      <p className={cn(SMALL, "mt-3.5")}>
        {featured ? `${featured.board.trackName} on ${simLabel(featured.source)}, best valid laps.` : BOARD.sampleNote}
      </p>
      {featured ? (
        <ol className={cn(styles.still, "mt-5 border-t border-bone/20")}>
          {rows.map((r) => (
            <li key={r.rank} className="flex justify-between gap-5 border-b border-bone/20 py-2.5 tabular-nums">
              <span>
                {r.rank}. {r.driver}
              </span>
              <span>{formatLapTime(r.timeMs)}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </Scene>
  );
}
