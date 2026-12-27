import type { LatestSession } from "@/lib/f1/latest";

export const NEWS = {
  meta: {
    title: "F1 News: the Last Session, in Numbers",
    description: "Who won, who gained places, how fast the cars were and what it did to the championship: the last Formula 1 session from its own data.",
  },
  loading: { title: "Still reading the last session", text: "The race data is on its way, which can take a minute or two after an update. Open the page again then." },
  order: { race: "At the flag", qualifying: "Qualifying" },
  speeds: "Top speeds",
  speedsNote: "The highest speed each team’s cars reached on track, in km/h.",
  standings: "The championship",
  drivers: "Drivers",
  teams: "Constructors",
  draw: "Draw it yourself",
  drawText: "26 kinds of plots, from any race since 2025. A free account has 10 of them and makes 30 plots a month.",
  plots: [
    { key: "track_comparison", name: "Two drivers on one lap" },
    { key: "tyre_stint", name: "Tyres and stops" },
    { key: "lap_distribution", name: "Every lap time" },
    { key: "throttle_brake", name: "Throttle and brake" },
    { key: "position_changes", name: "Places won and lost", isPro: true },
    { key: "race_pace_heatmap", name: "Race pace", isPro: true },
  ] as { key: string; name: string; isPro?: boolean }[],
  session: "The whole session",
  generator: "Make a plot",
};

const PLACES = ["pole", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const from = (start: number) => (start === 1 ? "from pole" : PLACES[start - 1] ? `from ${PLACES[start - 1]} on the grid` : `from ${start}th on the grid`);

/** What happened, said from the figures alone. */
export function newsSentences({ finish, best, session }: LatestSession): string {
  if (!finish.length) {
    const [pole, second] = best;
    if (!pole) return "";
    return `${pole.name} was quickest in ${session.toLowerCase()} with ${pole.LapTime}${second ? `, ${second.LapTimeDelta.toFixed(3)} s ahead of ${second.name}` : ""}.`;
  }
  const [first, second, third] = finish;
  const mover = [...finish].sort((a, b) => (b.start ?? b.position) - b.position - ((a.start ?? a.position) - a.position))[0];
  const gained = (mover?.start ?? 0) - (mover?.position ?? 0);
  return [
    `${first.name} won${first.start ? ` ${from(first.start)}` : ""}${second && third ? `, ahead of ${second.name} and ${third.name}` : ""}.`,
    best[0] && (best[0].Driver === first.code ? `The best lap went the same way: ${best[0].LapTime}.` : `${best[0].name} had the best lap, ${best[0].LapTime}.`),
    gained >= 3 ? `${mover.name} gained the most: ${gained} places.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
