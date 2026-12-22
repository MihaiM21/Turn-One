"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { WhoSees } from "@/components/settings/privacy-panel";
import { Desk } from "@/components/workbench/desk";
import { Panel } from "@/components/workbench/panel";
import { DRIVER_LAYOUTS, DRIVER_PANELS, OTHER_DRIVER_LAYOUTS, type DriverPanelId } from "@/lib/workbench/levels";

import { BestsPanel } from "./bests-panel";

const IDS = Object.keys(DRIVER_PANELS) as DriverPanelId[];
const OTHER_IDS = ["bests"] as const;

/** A driver's best laps. On your own page, also who else gets to see it. */
export function DriverDesk({ username }: { username: string }) {
  const { user } = useAuth();
  if (user?.username !== username) {
    return (
      <Desk
        page="other-driver"
        ids={OTHER_IDS}
        names={DRIVER_PANELS}
        layouts={OTHER_DRIVER_LAYOUTS}
        head={<h1 className="min-w-0 flex-1 truncate px-1.5 text-[17px] font-semibold text-ink max-stage:px-3 max-stage:pb-2.5">{username}</h1>}
        panel={() => ({ node: <BestsPanel key={username} username={username} isMe={false} /> })}
      />
    );
  }
  const panel = (id: DriverPanelId) => ({
    node:
      id === "bests" ? (
        <BestsPanel username={username} isMe />
      ) : (
        <Panel title={DRIVER_PANELS.visible} className="flex-1">
          <WhoSees />
        </Panel>
      ),
  });
  return <Desk page="driver" ids={IDS} names={DRIVER_PANELS} layouts={DRIVER_LAYOUTS} panel={panel} />;
}
