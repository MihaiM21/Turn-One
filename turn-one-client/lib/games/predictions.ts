import { PredictionStatus, type CreatePrediction, type Prediction } from "@/types/game-types";

/** In the order of the server's enum, which arrives as its number. */
const STATUSES = [PredictionStatus.PENDING, PredictionStatus.WON, PredictionStatus.LOST, PredictionStatus.PARTIAL, PredictionStatus.CANCELLED];

export const readStatus = (raw: PredictionStatus | number): PredictionStatus => (typeof raw === "number" ? (STATUSES[raw] ?? PredictionStatus.PENDING) : raw);

export const readPredictions = (list: Prediction[]): Prediction[] => list.map((p) => ({ ...p, status: readStatus(p.status) }));

export const STATUS_WORDS: Record<PredictionStatus, string> = {
  PENDING: "Waiting for the race",
  WON: "Won",
  PARTIAL: "Partly right",
  LOST: "Lost",
  CANCELLED: "Called off",
};

export type PredictionFilter = "all" | "pending" | "settled";

export const filterPredictions = (list: Prediction[], filter: PredictionFilter) =>
  filter === "all" ? list : list.filter((p) => (p.status === PredictionStatus.PENDING) === (filter === "pending"));

export const STAKES = Array.from({ length: 20 }, (_, i) => (i + 1) * 50);
export const FIRST_STAKE = 100;

/** What the form holds: everything as typed, empty for not picked. */
export interface Picks {
  raceId: string;
  p1: string;
  p2: string;
  p3: string;
  fastestLap: string;
  pole: string;
  safetyCar: "" | "yes" | "no";
  retirementLap: string;
  dnfs: string;
  stake: number;
}

export const NO_PICKS: Picks = { raceId: "", p1: "", p2: "", p3: "", fastestLap: "", pole: "", safetyCar: "", retirementLap: "", dnfs: "", stake: FIRST_STAKE };

const wholeNumber = (text: string): number | undefined => (/^\d+$/.test(text.trim()) ? Number(text) : undefined);

export function lapProblem(text: string): string | null {
  const lap = wholeNumber(text);
  return text.trim() === "" || (lap !== undefined && lap >= 1 && lap <= 70) ? null : "A lap from 1 to 70.";
}

export function dnfProblem(text: string): string | null {
  const count = wholeNumber(text);
  return text.trim() === "" || (count !== undefined && count <= 20) ? null : "A number from 0 to 20.";
}

export function toPrediction(picks: Picks, race: { name: string; start: Date }): CreatePrediction {
  return {
    raceId: picks.raceId,
    raceName: race.name,
    season: "2026",
    podiumP1: picks.p1 || undefined,
    podiumP2: picks.p2 || undefined,
    podiumP3: picks.p3 || undefined,
    fastestLapDriver: picks.fastestLap || undefined,
    polePositionDriver: picks.pole || undefined,
    firstRetirementLap: wholeNumber(picks.retirementLap),
    willThereBeASafetyCar: picks.safetyCar ? picks.safetyCar === "yes" : undefined,
    numberOfDnfs: wholeNumber(picks.dnfs),
    coinsWagered: picks.stake,
    raceDateTime: race.start,
  };
}

/** The same sum as `PredictionService.CalculatePayout` on the server. */
export function payout(picks: Picks): number {
  const made = [picks.p1, picks.p2, picks.p3, picks.fastestLap, picks.pole, picks.safetyCar, wholeNumber(picks.retirementLap), wholeNumber(picks.dnfs)].filter(
    (pick) => pick !== "" && pick !== undefined,
  ).length;
  return Math.floor(picks.stake * (1.5 + (made - 1) * 0.3));
}

/** The picks of a prediction in one line each. */
export function pickLines(p: Prediction): [name: string, value: string][] {
  const has = <T>(value: T | null | undefined): value is T => value !== null && value !== undefined && value !== "";
  const lines: [string, string][] = [];
  if (has(p.podiumP1)) lines.push(["1st", p.podiumP1]);
  if (has(p.podiumP2)) lines.push(["2nd", p.podiumP2]);
  if (has(p.podiumP3)) lines.push(["3rd", p.podiumP3]);
  if (has(p.polePositionDriver)) lines.push(["Pole", p.polePositionDriver]);
  if (has(p.fastestLapDriver)) lines.push(["Fastest lap", p.fastestLapDriver]);
  if (has(p.firstRetirementLap)) lines.push(["First retirement", `lap ${p.firstRetirementLap}`]);
  if (has(p.numberOfDnfs)) lines.push(["DNFs", String(p.numberOfDnfs)]);
  if (has(p.willThereBeASafetyCar)) lines.push(["Safety car", p.willThereBeASafetyCar ? "yes" : "no"]);
  return lines;
}
