import type { ChannelId } from "@/lib/lap/channels";

import type { Layout } from "./layout";

/** The panels of a lap. */
export type LapPanelId = "losses" | "track" | "traces" | "corners" | "laps" | "pedals" | "gears" | "grip" | "braking";

/** Panels only a lap of your own has, closed at every level to begin with. */
export type ExtraPanelId = "coach" | "session";

export type PanelId = LapPanelId | ExtraPanelId;

export const PANEL_NAMES: Record<PanelId, string> = {
  losses: "Where the time went",
  track: "Track",
  traces: "Traces",
  laps: "Laps",
  corners: "Corners",
  braking: "Braking zones",
  grip: "Grip used",
  pedals: "Pedal use",
  gears: "Time in each gear",
  coach: "Coach",
  session: "Session",
};

export const PANEL_IDS = Object.keys(PANEL_NAMES) as PanelId[];
export const EXTRA_PANEL_IDS: readonly ExtraPanelId[] = ["coach", "session"];

export type LevelId = "new" | "intermediate" | "advanced" | "expert";

export interface Level {
  id: LevelId;
  name: string;
  description: string;
  channels: ChannelId[];
  layout: Layout<LapPanelId>;
}

const row = (...parts: [share: number, layout: Layout<LapPanelId>][]): Layout<LapPanelId> => ({ split: "row", parts: parts.map(([share, layout]) => ({ share, layout })) });
const column = (...parts: [share: number, layout: Layout<LapPanelId>][]): Layout<LapPanelId> => ({
  split: "column",
  parts: parts.map(([share, layout]) => ({ share, layout })),
});

/**
 * How much of a lap to show. Every level is free for a driver's own laps, and a level is only where you
 * start: each panel and each trace can be switched on its own.
 */
export const LEVELS: Level[] = [
  {
    id: "new",
    name: "New",
    description: "Where you lost time, and what to do about it",
    channels: ["speed"],
    layout: row([0.4, "losses"], [0.6, column([0.6, "track"], [0.4, "traces"])]),
  },
  {
    id: "intermediate",
    name: "Intermediate",
    description: "Adds the gap, the pedals and your other laps",
    channels: ["gap", "speed", "throttle", "brake"],
    layout: row([0.34, column([0.72, "losses"], [0.28, "laps"])], [0.66, column([0.46, "track"], [0.54, "traces"])]),
  },
  {
    id: "advanced",
    name: "Advanced",
    description: "Traces first, with every corner measured",
    channels: ["gap", "speed", "throttle", "brake", "gear"],
    layout: row([0.62, "traces"], [0.38, column([0.4, "track"], [0.44, "corners"], [0.16, "laps"])]),
  },
  {
    id: "expert",
    name: "Expert",
    description: "Everything Turn One can work out from a lap",
    channels: ["gap", "speed", "throttle", "brake", "gear", "longitudinalG", "lateralG"],
    layout: row(
      [0.5, "traces"],
      [0.29, column([0.34, "track"], [0.36, "corners"], [0.3, "braking"])],
      [0.21, column([0.31, "grip"], [0.24, "pedals"], [0.26, "gears"], [0.19, "laps"])],
    ),
  },
];

export const levelNamed = (id: LevelId): Level => LEVELS.find((l) => l.id === id)!;
