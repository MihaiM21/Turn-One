import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AnatomyTour } from "@/components/rig/anatomy-tour";
import { PauseMotion } from "@/components/rig/pause-motion";
import { Flight, LapLabel, Readouts, Scene } from "@/components/rig/scene";
import { SceneList } from "@/components/rig/scene-list";
import { Channels, Display, GoLink, Lead, Rows } from "@/components/site-v2/ui";
import { towerRows } from "@/lib/site/board";
import { SAMPLE_BOARD } from "@/lib/site/home";
import { isV2 } from "@/lib/ui-v2";

export const metadata: Metadata = { title: "Instrument lab", robots: { index: false, follow: false } };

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
        <Display as="h1">drive</Display>
        <Lead className="mt-4">The car on a real lap of Paul Ricard, recorded with Turn One Link.</Lead>
        <PauseMotion className="mt-4 h-11 text-base font-semibold text-[#a59f94] underline underline-offset-4 hover:text-white" />
      </Scene>

      <Scene show="plate" align="bottom">
        <div className="grid items-end gap-x-15 gap-y-5 stage:grid-cols-[1.25fr_1fr]">
          <Display>plate</Display>
          <AnatomyTour />
        </div>
      </Scene>

      <Scene show="hands">
        <Display>hands</Display>
        <Channels className="mt-6" channels={[{ name: "Steering", unit: "left to right" }, { name: "Gear", unit: "reverse to top" }]} />
      </Scene>
      <Scene show="grip">
        <Display>grip</Display>
      </Scene>
      <Scene show="bare">
        <Display>bare</Display>
      </Scene>
      <Scene show="power">
        <Display>power</Display>
      </Scene>
      <Scene show="side" align="centre">
        <Display>side</Display>
        <Lead className="mt-4">Put back together.</Lead>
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
        <Display>lap</Display>
      </Scene>
      <Flight>
        <Scene show="wall">
          <Display>wall</Display>
        </Scene>
        <Scene show="wall">
          <Display>wall, T8</Display>
        </Scene>
      </Flight>

      <section className="gutter bg-background py-24">
        <Rows rows={[{ name: "A plain section", text: "Nothing is drawn behind it.", note: "Note" }]} />
      </section>

      <Scene show="led" align="right">
        <Display>led</Display>
      </Scene>
      <Scene show="tower" rows={towerRows(SAMPLE_BOARD)}>
        <Display>tower</Display>
      </Scene>
      <Scene show="profile">
        <Display>profile, and a list</Display>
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
        <Display>price</Display>
      </Scene>
      <Scene show="year" text="2025">
        <Display>year</Display>
      </Scene>
      <Scene show="engine">
        <Display>engine</Display>
      </Scene>
      <Scene show="chase">
        <Display>chase</Display>
      </Scene>
      <Scene show="lights" align="centre" className="group/lights">
        <Display>lights</Display>
        <GoLink href="/lab" className="mt-7 group-data-lights-out/lights:shadow-[0_0_0_4px_var(--bone)]">
          Lights out
        </GoLink>
      </Scene>
    </main>
  );
}
