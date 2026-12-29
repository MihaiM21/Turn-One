/** Prediction results: the races with guesses waiting, and settling them with what happened. */

import { f1_2026_races } from "@/lib/constants/f1_races";
import { CALENDAR, SEASON, type Weekend } from "@/lib/f1/calendar";
import { request } from "@/lib/simracing/api";

import { sendJson, wholeNumber } from "./words";

export interface Prediction {
  id: string;
  raceId: string;
  raceName: string;
  podiumP1?: string | null;
  podiumP2?: string | null;
  podiumP3?: string | null;
  fastestLapDriver?: string | null;
  polePositionDriver?: string | null;
  coinsWagered: number;
  potentialPayout: number;
  raceDateTime: string;
  username?: string | null;
}

export interface Race {
  id: string;
  name: string;
  place: string;
  /** Empty when the calendar doesn't say. */
  startsAt: string;
  waiting: Prediction[];
}

/** The calendar with what is waiting on each race, any race of last season that still has guesses, and any that is on neither. */
export function racesWith(waiting: Prediction[]): Race[] {
  const has = new Set(waiting.map((p) => p.raceId));
  const known: (Weekend & { raceId: string })[] = [...f1_2026_races.filter((r) => has.has(r.raceId)), ...CALENDAR.filter((r) => r.round !== null)];
  const races: Race[] = known.map((race) => {
    const start = race.sessions.find((s) => s.name === "Race")?.startTime;
    return {
      id: race.raceId,
      name: race.grandPrix,
      place: `${race.circuit}, ${race.country}`,
      startsAt: start ? new Date(start).toISOString() : "",
      waiting: [],
    };
  });
  for (const prediction of waiting) {
    let race = races.find((r) => r.id === prediction.raceId);
    if (!race) {
      race = { id: prediction.raceId, name: prediction.raceName || prediction.raceId, place: "Not on the calendar", startsAt: prediction.raceDateTime, waiting: [] };
      races.push(race);
    }
    race.waiting.push(prediction);
  }
  return races;
}

export const coinTotals = (predictions: Prediction[]) => ({
  wagered: predictions.reduce((sum, p) => sum + p.coinsWagered, 0),
  payout: predictions.reduce((sum, p) => sum + p.potentialPayout, 0),
});

export const DRIVER_FIELDS = [
  { key: "podiumP1", label: "Winner" },
  { key: "podiumP2", label: "Second" },
  { key: "podiumP3", label: "Third" },
  { key: "fastestLapDriver", label: "Fastest lap" },
  { key: "polePositionDriver", label: "Pole position" },
] as const;
export type DriverField = (typeof DRIVER_FIELDS)[number]["key"];

export type ResultForm = Record<DriverField, string> & { firstRetirementLap: string; numberOfDnfs: string; safetyCar: "" | "yes" | "no" };

export const EMPTY_RESULT: ResultForm = {
  podiumP1: "",
  podiumP2: "",
  podiumP3: "",
  fastestLapDriver: "",
  polePositionDriver: "",
  firstRetirementLap: "",
  numberOfDnfs: "",
  safetyCar: "",
};

const LIMITS = { firstRetirementLap: [1, 80], numberOfDnfs: [0, 22] } as const;
export type NumberField = keyof typeof LIMITS;

export function numberProblem(field: NumberField, text: string): string | null {
  if (!text.trim()) return null;
  const [least, most] = LIMITS[field];
  const value = wholeNumber(text);
  return value === null || value < least || value > most ? `A number from ${least} to ${most}.` : null;
}

/** What is sent, leaving out what wasn't filled in. Null while something typed can't be a result. */
export function resultsOf(form: ResultForm) {
  if (numberProblem("firstRetirementLap", form.firstRetirementLap) || numberProblem("numberOfDnfs", form.numberOfDnfs)) return null;
  const lap = wholeNumber(form.firstRetirementLap);
  const dnfs = wholeNumber(form.numberOfDnfs);
  return {
    podiumP1: form.podiumP1,
    podiumP2: form.podiumP2,
    podiumP3: form.podiumP3,
    fastestLapDriver: form.fastestLapDriver,
    polePositionDriver: form.polePositionDriver,
    firstRetirementLap: lap ?? undefined,
    numberOfDnfs: dnfs ?? undefined,
    willThereBeASafetyCar: form.safetyCar ? form.safetyCar === "yes" : undefined,
  };
}

export const filled = (form: ResultForm) => Object.values(form).filter((v) => v.trim()).length;

/** `Winner Lando Norris, safety car yes`, to read before it is applied. */
export function resultsLine(form: ResultForm): string {
  const parts: string[] = DRIVER_FIELDS.filter((f) => form[f.key]).map((f) => `${f.label.toLowerCase()} ${form[f.key]}`);
  if (form.firstRetirementLap.trim()) parts.push(`first retirement on lap ${form.firstRetirementLap.trim()}`);
  if (form.numberOfDnfs.trim()) parts.push(`${form.numberOfDnfs.trim()} retirements`);
  if (form.safetyCar) parts.push(`safety car ${form.safetyCar}`);
  return parts.join(", ");
}

export interface Settled {
  settledCount: number;
  winnersCount: number;
  partialWinnersCount: number;
  losersCount: number;
  totalCoinsAwarded: number;
  totalPointsAwarded: number;
  settledUsernames: string[];
}

export const getWaiting = async () => (await request<{ data: Prediction[] | null }>("/api/Prediction/all/pending")).data ?? [];

export async function settleRace(race: Race, form: ResultForm): Promise<Settled> {
  const body = { raceId: race.id, raceName: race.name, season: /^\d{4}/.exec(race.id)?.[0] ?? String(SEASON), ...resultsOf(form) };
  return (await request<{ data: Settled }>(`/api/Prediction/race/${encodeURIComponent(race.id)}/validate`, sendJson("POST", body))).data;
}
