import type { ReactNode } from "react";

import { LEVELS, type LevelId } from "@/lib/workbench/levels";

import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_SETTINGS === "1") {
    const [{ SettingsDesk }, { LevelSketch }] = await Promise.all([import("@/components/settings/settings-desk"), import("@/components/site-v2/auth/level-sketch")]);
    // Drawn here: the browser doesn't need the sample lap for it.
    const sketches = Object.fromEntries(LEVELS.map(({ id, layout }) => [id, <LevelSketch key={id} layout={layout} className="block w-full bg-[#262626]" />])) as Record<LevelId, ReactNode>;
    return <SettingsDesk sketches={sketches} />;
  }
  return <OldPage />;
}
