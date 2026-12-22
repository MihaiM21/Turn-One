import { costliest } from "./corners";
import { numberWord } from "./format";
import type { LapPart, LapView } from "./view";

type Story = Pick<LapView, "number" | "refNumber" | "refName" | "isRefBest" | "gapS" | "corners" | "whyAlone">;

/** Less than this is the same time, seconds. */
const SAME_S = 0.005;

/** How a lap compares, in one sentence. */
export function headline({ number, refNumber, refName, isRefBest, gapS }: Story): string {
  if (refNumber === null) return `Lap ${number} by itself.`;
  const gap = Math.abs(gapS).toFixed(2);
  if (Math.abs(gapS) < SAME_S) return `Lap ${number} took exactly as long as ${refName}.`;
  if (gapS < 0) return `Lap ${number} is ${gap} s quicker than ${refName}.`;
  return isRefBest ? `Lap ${number} is ${gap} s off ${refName.replace(" lap", "")}.` : `Lap ${number} is ${gap} s slower than ${refName}.`;
}

/** Where that came from: a few corners, and everything else together. */
export function breakdown({ refNumber, gapS, corners, whyAlone }: Story): string {
  if (refNumber === null) return whyAlone ?? "Drive another full lap, or pick one to compare it with, and the time lost in each corner shows up here.";
  const costly = costliest(corners);
  if (!costly.length) return "No single corner cost much time.";
  const cost = costly.reduce((sum, c) => sum + c.lossS, 0);
  const rest = gapS - cost;
  const first = `${numberWord(costly.length)} corner${costly.length === 1 ? "" : "s"} cost ${cost.toFixed(2)} s.`;
  if (Math.abs(rest) < SAME_S) return first;
  return `${first} The rest was ${Math.abs(rest).toFixed(2)} s ${rest < 0 ? "quicker" : "slower"}.`;
}

const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** The one thing to look at first, for somewhere with room for a few words. */
export function firstToLook(story: Story): { corner: number | null; lead: string; rest: string } {
  const [worst, ...others] = story.refNumber === null ? [] : costliest(story.corners);
  if (!worst) return { corner: null, lead: headline(story), rest: story.refNumber === null ? "" : breakdown(story) };
  const next = others.slice(0, 2);
  const together = next.reduce((sum, c) => sum + c.lossS, 0);
  return {
    corner: worst.number,
    lead: `${worst.name} is where to look first.`,
    rest: `It cost ${worst.lossS.toFixed(2)} s on lap ${story.number}.${next.length ? ` ${listed(next.map((c) => c.name))} cost ${together.toFixed(2)} s${next.length > 1 ? " together" : ""}.` : ""}`,
  };
}

const PART_NAMES: Record<LapPart, string> = {
  track: "the car’s position",
  throttle: "the throttle",
  brake: "the brake",
  gear: "the gear",
  forces: "the forces on the car",
};

/** Why a panel is empty. */
export const missing = (lap: Pick<LapView, "sim">, part: LapPart): string => `${lap.sim} didn’t send ${PART_NAMES[part]} on this lap.`;
