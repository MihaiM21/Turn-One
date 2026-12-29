import { costliest } from "@/lib/lap/corners";
import { numberWord } from "@/lib/lap/format";
import { LAP } from "@/lib/lap/sample";
import { SAMPLE_RECORDING } from "@/lib/lap/recording";
import type { ViewName } from "@/lib/rig/views";

/**
 * Every word on the Home page that no other page has. Figures come from the recorded lap or from code, never from here:
 * `lib/site/__tests__/home.test.ts` checks the ones that are written out.
 */

const costly = costliest(LAP.corners);
const worst = costly[0];
const seconds = (value: number) => value.toFixed(2);

export const HERO = {
  title: "Find the tenth in every corner",
  text: "Turn One records every lap you drive in ACC, EA SPORTS F1 25 and iRacing, and shows you where the time went.",
  apart: "Take it apart",
  note: `The car is driving a real lap of ${SAMPLE_RECORDING.track}, recorded with Turn One Link.`,
};

export const APART_TITLE = "Every part has something to say";

export interface PartsScene {
  view: ViewName;
  title: string;
  channels: { name: string; unit: string }[];
}

/** What Link writes down, told along the car. Names and units as in lib/simracing/protocol.ts. */
export const PARTS_SCENES: PartsScene[] = [
  {
    view: "hands",
    title: "What your hands did",
    channels: [
      { name: "Steering", unit: "left to right" },
      { name: "Gear", unit: "reverse to top" },
      { name: "Clutch", unit: "0–100 %" },
    ],
  },
  {
    view: "grip",
    title: "What the tyres gave you",
    channels: [
      { name: "Throttle and brake", unit: "0–100 %" },
      { name: "g-force", unit: "three directions" },
      { name: "Brake temperature", unit: "each wheel, ACC and F1 25" },
    ],
  },
  {
    view: "bare",
    title: "What the engine was doing",
    channels: [
      { name: "Engine speed", unit: "rpm" },
      { name: "Road speed", unit: "km/h" },
      { name: "Fuel", unit: "litres, kg on F1 25" },
    ],
  },
  {
    view: "power",
    title: "How much charge was left",
    channels: [
      { name: "Energy store", unit: "joules, F1 25" },
      { name: "Deploy mode", unit: "F1 25" },
    ],
  },
];

export const TOGETHER = {
  title: "Put it back together and it’s one lap",
  // The server keeps a lap on a 2 m grid (LapGrid.StepM).
  text: "Every channel, every two metres of the track. Any two laps line up, so the difference between them has nowhere to hide.",
};

export const LOSSES = {
  title: `${numberWord(costly.length)} corners cost this one ${seconds(costly.reduce((sum, c) => sum + c.lossS, 0))} seconds`,
  text: "Red is where it lost time to the driver’s best, green is where it won some back. You see it before you read a single chart.",
  /** Where each name stands from its corner, pixels. */
  labels: costly.map((corner) => ({
    corner,
    offset: ({ T7: [60, 83] } as Record<string, [number, number]>)[corner.name] ?? ([0, -45] as [number, number]),
  })),
};

export const WHY = {
  title: "Then you see why",
  text: "The wall standing on the track is speed. White is this lap, purple is the best one. Where the white drops below the purple, time is leaking.",
};

export const WORST = {
  corner: worst,
  title: `${worst.name}, too slow in the middle`,
  text: `That corner alone cost ${seconds(worst.lossS)} s, and most of it went ${worst.lossOutS > worst.lossInS ? "on the way out" : "on the way in"}.`,
};

export const TOOL = {
  title: "Open the whole lap",
  text: "This is the real tool. Pick a corner, drag across the traces, press play. Start on New and go up a level when you want more. It’s free for your own laps.",
  lap: { name: `${SAMPLE_RECORDING.track}, ${SAMPLE_RECORDING.car}`, against: `Lap ${LAP.number} against lap ${LAP.refNumber}` },
};

export const BOARD = {
  title: "Take the next place",
  text: "Every sim, track and car has a board. A lap is checked on the server before it ranks: valid in the sim, full distance, sectors that add up.",
  sampleNote: "Your lap is real. The other names and times are samples.",
};

/** Shown while no real board has laps. The driver's own time is the recorded lap. */
export const SAMPLE_BOARD: BoardRow[] = [
  { rank: 12, driver: "Slipstream", timeMs: 123911 },
  { rank: 13, driver: "Late Apex", timeMs: 124131 },
  { rank: 14, driver: "You", timeMs: SAMPLE_RECORDING.ref.timeMs, isYou: true },
  { rank: 15, driver: "Northloop", timeMs: 124870 },
];

export interface BoardRow {
  rank: number;
  driver: string;
  timeMs: number;
  isYou?: boolean;
}

export const FAQ = {
  title: "Before you ask",
  items: [
    {
      question: "Which sims work?",
      answer:
        "Assetto Corsa Competizione has full support. EA SPORTS F1 25 with the 2026 Season Pack (on PC, or PS5 and Xbox over your network) and iRacing have early support: still to be proven on real laps, so tell us if one looks wrong. Original Assetto Corsa is experimental: laps are recorded but don’t rank yet.",
    },
    {
      question: "Does Link touch the game?",
      answer: "No. It reads the telemetry that dashboards and wheel apps already use. It never writes to the game or its memory.",
    },
    {
      question: "Who can see my laps?",
      answer: "Only you, until you share a session. Your best valid laps appear on leaderboards under your name, anonymously, or not at all.",
    },
    {
      question: "What does it cost?",
      answer:
        "Your own laps are free, at every level. Paid plans add other drivers’ laps, coaching tips, overlays and spectating. They aren’t on sale yet.",
    },
  ],
};
