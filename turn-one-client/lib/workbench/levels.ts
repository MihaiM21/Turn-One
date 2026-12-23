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

const row = <Id extends string>(...parts: [share: number, layout: Layout<Id>][]): Layout<Id> => ({ split: "row", parts: parts.map(([share, layout]) => ({ share, layout })) });
const column = <Id extends string>(...parts: [share: number, layout: Layout<Id>][]): Layout<Id> => ({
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

export type HomePanelId = "last" | "track" | "sessions" | "rivals" | "times" | "link";

export const HOME_PANELS: Record<HomePanelId, string> = {
  last: "Last session",
  track: "Track",
  sessions: "Sessions",
  rivals: "Next driver ahead",
  times: "Lap times",
  link: "Turn One Link",
};

export const HOME_LAYOUTS: Record<LevelId, Layout<HomePanelId>> = {
  new: row<HomePanelId>([0.42, column<HomePanelId>([0.46, "last"], [0.54, "track"])], [0.58, "sessions"]),
  intermediate: row<HomePanelId>(
    [0.38, column<HomePanelId>([0.42, "last"], [0.58, "track"])],
    [0.62, column<HomePanelId>([0.58, "sessions"], [0.42, "rivals"])],
  ),
  advanced: row<HomePanelId>(
    [0.32, column<HomePanelId>([0.4, "last"], [0.6, "track"])],
    [0.68, column<HomePanelId>([0.52, "sessions"], [0.48, row<HomePanelId>([0.55, "times"], [0.45, "rivals"])])],
  ),
  expert: row<HomePanelId>(
    [0.27, column<HomePanelId>([0.36, "last"], [0.44, "track"], [0.2, "link"])],
    [0.73, column<HomePanelId>([0.52, "sessions"], [0.48, row<HomePanelId>([0.55, "times"], [0.45, "rivals"])])],
  ),
};

export type LapsPanelId = "sessions" | "laps" | "times";

export const LAPS_PANELS: Record<LapsPanelId, string> = { sessions: "Sessions", laps: "Laps in this session", times: "Lap times" };

export const LAPS_LAYOUTS: Record<LevelId, Layout<LapsPanelId>> = {
  new: row<LapsPanelId>([0.55, "sessions"], [0.45, "laps"]),
  intermediate: row<LapsPanelId>([0.58, "sessions"], [0.42, column<LapsPanelId>([0.6, "laps"], [0.4, "times"])]),
  advanced: row<LapsPanelId>([0.6, "sessions"], [0.4, column<LapsPanelId>([0.6, "laps"], [0.4, "times"])]),
  expert: row<LapsPanelId>([0.62, "sessions"], [0.38, column<LapsPanelId>([0.55, "laps"], [0.45, "times"])]),
};

export type LivePanelId = "gap" | "track" | "inputs" | "lap" | "grip" | "car" | "tyres";

export const LIVE_PANELS: Record<LivePanelId, string> = {
  gap: "Gap to your best",
  track: "Track",
  inputs: "Last 12 seconds",
  lap: "This lap",
  grip: "Grip used",
  car: "Car",
  tyres: "Tyres and brakes",
};

export const LIVE_LAYOUTS: Record<LevelId, Layout<LivePanelId>> = {
  new: column<LivePanelId>([0.42, "gap"], [0.58, "track"]),
  intermediate: column<LivePanelId>([0.36, "gap"], [0.64, row<LivePanelId>([0.55, "track"], [0.45, "inputs"])]),
  advanced: column<LivePanelId>([0.34, "gap"], [0.66, row<LivePanelId>([0.42, "track"], [0.34, "inputs"], [0.24, "lap"])]),
  expert: column<LivePanelId>(
    [0.3, "gap"],
    [0.7, row<LivePanelId>([0.36, "track"], [0.36, "inputs"], [0.28, column<LivePanelId>([0.5, "lap"], [0.5, "grip"])])],
  ),
};

export type BoardsPanelId = "board" | "you" | "totals";

export const BOARDS_PANELS: Record<BoardsPanelId, string> = { board: "Lap times", you: "You and the driver ahead", totals: "All-time totals" };

export const BOARDS_LAYOUTS: Record<LevelId, Layout<BoardsPanelId>> = {
  new: row<BoardsPanelId>([0.66, "board"], [0.34, "you"]),
  intermediate: row<BoardsPanelId>([0.68, "board"], [0.32, "you"]),
  advanced: row<BoardsPanelId>([0.66, "board"], [0.34, column<BoardsPanelId>([0.55, "you"], [0.45, "totals"])]),
  expert: row<BoardsPanelId>([0.66, "board"], [0.34, column<BoardsPanelId>([0.5, "you"], [0.5, "totals"])]),
};

/** For a page with the same panels at every level: there a level only changes the size of the text. */
const always = <Id extends string>(layout: Layout<Id>): Record<LevelId, Layout<Id>> => ({ new: layout, intermediate: layout, advanced: layout, expert: layout });

export type SettingsPanelId = "level" | "units" | "privacy";

export const SETTINGS_PANELS: Record<SettingsPanelId, string> = { level: "How much to show", units: "Units", privacy: "Who can see your laps" };

export const SETTINGS_LAYOUTS = always(row<SettingsPanelId>([0.62, "level"], [0.38, column<SettingsPanelId>([0.3, "units"], [0.7, "privacy"])]));

export type ComputersPanelId = "computers" | "sims";

export const COMPUTERS_PANELS: Record<ComputersPanelId, string> = { computers: "Computers", sims: "Sims" };

export const COMPUTERS_LAYOUTS = always(row<ComputersPanelId>([0.46, "computers"], [0.54, "sims"]));

export type DriverPanelId = "bests" | "visible";

export const DRIVER_PANELS: Record<DriverPanelId, string> = { bests: "Personal bests", visible: "Who can see this" };

export const DRIVER_LAYOUTS = always(row<DriverPanelId>([0.68, "bests"], [0.32, "visible"]));

/** Somebody else's page: what they let others see is theirs to know. */
export const OTHER_DRIVER_LAYOUTS = always<"bests">("bests");

export type OverlaysPanelId = "sources" | "links";

export const OVERLAYS_PANELS: Record<OverlaysPanelId, string> = { sources: "Browser sources for OBS", links: "Links" };

export const OVERLAYS_LAYOUTS = always(row<OverlaysPanelId>([0.66, "sources"], [0.34, "links"]));

export type RewardsPanelId = "balance" | "earn";

export const REWARDS_PANELS: Record<RewardsPanelId, string> = { balance: "Coins and level", earn: "Earn and spend" };

export const REWARDS_LAYOUTS = always(row<RewardsPanelId>([0.64, "balance"], [0.36, "earn"]));

export type AdminLapsPanelId = "laps" | "lap" | "uploads";

export const ADMIN_LAPS_PANELS: Record<AdminLapsPanelId, string> = { laps: "All laps", lap: "Lap", uploads: "Lost uploads" };

export const ADMIN_LAPS_LAYOUTS = always(row<AdminLapsPanelId>([0.68, "laps"], [0.32, column<AdminLapsPanelId>([0.68, "lap"], [0.32, "uploads"])]));

export type BackupsPanelId = "backups" | "bring" | "sources";

export const BACKUPS_PANELS: Record<BackupsPanelId, string> = { backups: "Backups", bring: "Bring data in", sources: "What goes in" };

export const BACKUPS_LAYOUTS = always(row<BackupsPanelId>([0.62, "backups"], [0.38, column<BackupsPanelId>([0.55, "bring"], [0.45, "sources"])]));
