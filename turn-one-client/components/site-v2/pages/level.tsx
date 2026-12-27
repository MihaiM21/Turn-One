import { Scene } from "@/components/rig/scene";
import { LevelChoice } from "@/components/site-v2/auth/level-choice";
import { LevelSketch } from "@/components/site-v2/auth/level-sketch";
import { Display, Lead } from "@/components/site-v2/ui";
import { LEVELS } from "@/lib/workbench/levels";
import { LEVEL } from "@/lib/site/auth";

export function LevelPage({ next }: { next: string }) {
  return (
    <main>
      <Scene first show="lap" align="bottom" className="bg-background/70">
        <Display as="h1">{LEVEL.title}</Display>
        <Lead className="mt-4 max-w-[62ch]">{LEVEL.text}</Lead>
        <LevelChoice
          next={next}
          levels={LEVELS.map(({ id, name, description, layout }) => ({
            id,
            name,
            description,
            sketch: <LevelSketch layout={layout} className="block w-full bg-panel-raised" />,
          }))}
        />
      </Scene>
    </main>
  );
}
