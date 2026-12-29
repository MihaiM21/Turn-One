import { PLAN_FEATURES, type SimRacingPlanFeatures } from "@/lib/plan-features";
import { planCopy } from "@/lib/plans";

/** What a driver needs for a feature: "Free", or the name of the first plan that has it. */
function planFor(feature: keyof SimRacingPlanFeatures): string {
  if (PLAN_FEATURES.BASIC[feature]) return "Free";
  return planCopy(PLAN_FEATURES.PRO[feature] ? "PRO" : "ELITE").name;
}

export const PRODUCT = {
  meta: {
    title: "Product: Lap Analysis for ACC, F1 25 and iRacing",
    description:
      "Where the time went, corner by corner, with the track, the traces, braking, grip, pedals and gears of the same lap. Free for your own laps, at every level.",
  },
  title: "One lap, every side of it",
  text: "Every panel reads the same lap at the same point. Move along one and all the others follow.",
  tryIt: "Try it on a real lap",
};

export const PRODUCT_CHAPTERS = [
  {
    title: "Inside a lap",
    rows: [
      { name: "Where the time went", text: "The corners that cost you, in order, and what changed in each one", note: "Free" },
      { name: "Track", text: "The circuit coloured by gap, speed, pedals or gear, with speed standing beside it as a wall", note: "Free" },
      { name: "Traces", text: "Gap, speed, throttle, brake, gear and g on one axis", note: "Free" },
      { name: "Corners and braking", text: "Slowest speed, braking point and throttle point, against your best", note: "Free" },
      { name: "Grip, pedals, gears", text: "How much of the tyre you use and how the lap splits up", note: "Free" },
      { name: "Other drivers’ laps", text: `Up to ${PLAN_FEATURES.PRO.maxOverlayLaps} laps on the same axis`, note: planFor("compareOthers") },
      { name: "Coaching tips", text: "What to change in the lap you picked", note: planFor("coachingTips") },
    ],
  },
  {
    title: "Around it",
    rows: [
      { name: "On your phone", text: "The gap to your best, lap times, tyres and fuel while you drive, on a phone beside the wheel", note: "Free" },
      { name: "Live", text: "Speed, gear, pedals and tyres in your browser as you drive", note: "Free" },
      { name: "Leaderboards", text: "Best valid laps per sim, track and car", note: "Free" },
      { name: "Your page", text: "Your bests and your places, under your name, anonymously, or not at all", note: "Free" },
      { name: "F1 Archive", text: "Results and telemetry from past sessions", note: "Free" },
      { name: "Overlays", text: "Cockpit, lap timer and leaderboard for OBS", note: planFor("overlayTokens") },
      { name: "Spectate", text: "Watch public live sessions as they happen", note: planFor("spectatePublic") },
    ],
  },
  {
    title: "Next on the list",
    text: "Not built yet.",
    rows: [
      { name: "Measured tips", text: "Metres and km/h to change in your three worst corners", note: "Planned" },
      { name: "Setups tied to laps", text: "Setups sorted by the lap each one produced", note: "Planned" },
      { name: "Weekly hotlap", text: "One shared target each week", note: "Planned" },
      { name: "Romanian", text: "The website, Link and the tips", note: "Planned" },
    ],
  },
];
