import { PLAN_FEATURES, type PlanType, type SimRacingPlanFeatures } from "@/lib/plan-features";
import { planCopy } from "@/lib/plans";

import type { Question } from "./shared";

export const PRICING = {
  meta: {
    title: "Pricing: Your Own Laps Are Free",
    description:
      "Recording and reading your own sim laps is free, at every level. Paid plans add other drivers’ laps, coaching tips, OBS overlays and spectating.",
  },
  title: "Your own laps are free",
  text: "Record them, read them at every level, put them on the board. Paid plans add other drivers, coaching and streaming. They aren’t on sale yet.",
};

const PLAN_TYPES: PlanType[] = ["BASIC", "PRO", "ELITE"];

export const PRICING_PLANS = PLAN_TYPES.map((type) => ({ name: planCopy(type).name, price: `$${planCopy(type).price}` }));

const all = [true, true, true];
const by = (feature: keyof SimRacingPlanFeatures) => PLAN_TYPES.map((type) => PLAN_FEATURES[type][feature] as boolean);

/** One line per thing, one value per plan. Paid features come from the same table the app uses. */
export const PRICING_ROWS: { name: string; values: (boolean | string)[] }[] = [
  { name: "Every lap recorded and kept", values: all },
  { name: "All four levels, for your own laps", values: all },
  { name: "Your phone beside the wheel", values: all },
  { name: "Leaderboards and your page", values: all },
  { name: "F1 Archive", values: all },
  { name: "Laps side by side", values: PLAN_TYPES.map((type) => String(PLAN_FEATURES[type].maxOverlayLaps)) },
  { name: "Other drivers’ laps", values: by("compareOthers") },
  { name: "Coaching tips for each lap", values: by("coachingTips") },
  { name: "OBS overlays", values: by("overlayTokens") },
  { name: "Spectate live sessions", values: by("spectatePublic") },
  { name: "Coach chat, when it launches", values: by("coachingChat") },
  { name: "Tokens each month", values: PLAN_TYPES.map((type) => String(planCopy(type).tokens)) },
];

export const PRICING_QUESTIONS: Question[] = [
  { question: "Can I buy a paid plan today?", answer: "Not yet. Write to us and we’ll tell you when they open." },
  {
    question: "Will the free plan stay free?",
    answer:
      "Yes. Recording, keeping and reading your own laps is free, with every channel your sim sends. We don’t delete your older sessions.",
  },
  {
    question: "What are tokens for?",
    answer: "Making plots from past F1 sessions in the plot generator. Your own laps never cost tokens.",
  },
  {
    question: "I run a league or a channel. Is there something for me?",
    answer: "There is no separate plan. Write to us and tell us what you need.",
  },
];
