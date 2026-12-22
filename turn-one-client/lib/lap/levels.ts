import type { ChannelId } from "./channels";

export type PanelId = "losses" | "track" | "traces" | "corners" | "laps" | "pedals" | "gears" | "grip" | "braking";

/** Panels side by side (`row`) or on top of each other (`column`), with the share each one takes. */
export type Layout = PanelId | { split: "row" | "column"; parts: { share: number; layout: Layout }[] };

export type LevelId = "new" | "intermediate" | "advanced" | "expert";

export interface Level {
  id: LevelId;
  name: string;
  description: string;
  channels: ChannelId[];
  layout: Layout;
}

const row = (...parts: [share: number, layout: Layout][]): Layout => ({ split: "row", parts: parts.map(([share, layout]) => ({ share, layout })) });
const column = (...parts: [share: number, layout: Layout][]): Layout => ({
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

/** Every panel of a layout, in reading order. */
export const panelsOf = (layout: Layout): PanelId[] => (typeof layout === "string" ? [layout] : layout.parts.flatMap((p) => panelsOf(p.layout)));
