import type { ReactNode } from "react";

import { SettingsDesk } from "@/components/settings/settings-desk";
import { LevelSketch } from "@/components/site-v2/auth/level-sketch";
import { LEVELS, type LevelId } from "@/lib/workbench/levels";

export default function Page() {
  // Drawn here: the browser doesn't need the sample lap for it.
  const sketches = Object.fromEntries(LEVELS.map(({ id, layout }) => [id, <LevelSketch key={id} layout={layout} className="block w-full bg-panel-raised" />])) as Record<LevelId, ReactNode>;
  return <SettingsDesk sketches={sketches} />;
}
