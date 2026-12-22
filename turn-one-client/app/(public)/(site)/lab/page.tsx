import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AnatomyTour } from "@/components/rig/anatomy-tour";
import { PauseMotion } from "@/components/rig/pause-motion";
import { Flight, LapLabel, Readouts, Scene } from "@/components/rig/scene";
import { SceneList } from "@/components/rig/scene-list";
import { Channels, GoLink, Rows } from "@/components/site-v2/ui";
import { isV2 } from "@/lib/ui-v2";

export const metadata: Metadata = { title: "Instrument lab", robots: { index: false, follow: false } };

const title = "font-display text-balance text-[clamp(2.6rem,5.9vw,5.9rem)] leading-[0.88] tracking-[-0.008em] text-bone";
const text = "mt-3.5 max-w-[44ch] text-pretty text-[clamp(1.03rem,1.4vw,1.25rem)] text-[#d2d2d2] stage:mt-5";

/**
 * Every scene of the 3D instrument in one place, to look at on different screens. Switched off for
 * visitors: `NEXT_PUBLIC_UI_V2=site,lab` shows it.
 */
export default function LabPage() {
  if (!isV2("lab")) notFound();
  return (
    <main>
      <Scene
        first
        show="drive"
        aside={
          <Readouts className="stage:absolute stage:bottom-10 stage:right-[max(1.25rem,calc((100%-77.5rem)/2))]" />
        }
      >
        <h1 className={title}>drive</h1>
        <p className={text}>The car on a real lap of Paul Ricard, recorded with Turn One Link.</p>
        <PauseMotion className="mt-4 h-11 text-base font-semibold text-[#a59f94] underline underline-offset-4 hover:text-white" />
      </Scene>

      <Scene show="plate" align="bottom">
        <div className="grid items-end gap-x-15 gap-y-5 stage:grid-cols-[1.25fr_1fr]">
          <h2 className={title}>plate</h2>
          <AnatomyTour />
        </div>
      </Scene>

      <Scene show="hands">
        <h2 className={title}>hands</h2>
        <Channels className="mt-6" channels={[{ name: "Steering", unit: "left to right" }, { name: "Gear", unit: "reverse to top" }]} />
      </Scene>
      <Scene show="grip">
        <h2 className={title}>grip</h2>
      </Scene>
      <Scene show="bare">
        <h2 className={title}>bare</h2>
      </Scene>
      <Scene show="power">
        <h2 className={title}>power</h2>
      </Scene>
      <Scene show="side" align="centre">
        <h2 className={title}>side</h2>
        <p className={text}>Put back together.</p>
      </Scene>

      <Scene
        show="lap"
        aside={
          <>
            <LapLabel sample={553} offset={[0, -45]}>
              T8 <span className="ml-1 text-[#ff4459]">+1.22</span>
            </LapLabel>
            <LapLabel sample={70} offset={[0, -45]}>
              T1 <span className="ml-1 text-[#ff4459]">+0.76</span>
            </LapLabel>
            <LapLabel sample={537} offset={[60, 83]}>
              T7 <span className="ml-1 text-[#ff4459]">+0.50</span>
            </LapLabel>
          </>
        }
      >
        <h2 className={title}>lap</h2>
      </Scene>
      <Flight>
        <Scene show="wall">
          <h2 className={title}>wall</h2>
        </Scene>
        <Scene show="wall">
          <h2 className={title}>wall, T8</h2>
        </Scene>
      </Flight>

      <section className="gutter bg-background py-24">
        <Rows rows={[{ name: "A plain section", text: "Nothing is drawn behind it.", note: "Note" }]} />
      </section>

      <Scene show="led" align="right">
        <h2 className={title}>led</h2>
      </Scene>
      <Scene show="tower">
        <h2 className={title}>tower</h2>
      </Scene>
      <Scene show="profile">
        <h2 className={title}>profile, and a list</h2>
        <SceneList
          items={[
            { name: "profile", text: "Side on, beside text", href: "/lab", scene: "profile" },
            { name: "hands", text: "The steering wheel", href: "/lab", scene: "hands" },
            { name: "plan", text: "From above", href: "/lab", scene: "plan" },
            { name: "bare", text: "Without bodywork", href: "/lab", scene: "bare" },
          ]}
        />
      </Scene>
      <Scene show="price" text="$0">
        <h2 className={title}>price</h2>
      </Scene>
      <Scene show="year" text="2025">
        <h2 className={title}>year</h2>
      </Scene>
      <Scene show="engine">
        <h2 className={title}>engine</h2>
      </Scene>
      <Scene show="chase">
        <h2 className={title}>chase</h2>
      </Scene>
      <Scene show="lights" align="centre" className="group/lights">
        <h2 className={title}>lights</h2>
        <GoLink href="/lab" className="mt-7 group-data-lights-out/lights:shadow-[0_0_0_4px_var(--bone)]">
          Lights out
        </GoLink>
      </Scene>
    </main>
  );
}
