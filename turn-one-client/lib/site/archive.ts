export const ARCHIVE = {
  meta: {
    title: "F1 Archive: Session Results and Telemetry",
    description:
      "Results, top speeds and throttle telemetry from past Grand Prix weekends: qualifying, sprints and races. Free, without an account.",
  },
  title: "F1 Archive",
  text: "Results and telemetry from race weekends since 2025, race by race. A new session joins once its data is complete.",
};

export const seasonTitle = (year: number, races: number) => `${year}, ${races} ${races === 1 ? "race" : "races"}`;

export const seasonText = (races: number) =>
  `${races} race ${races === 1 ? "weekend" : "weekends"} with results. Every session has its lap times, top speeds and throttle use.`;

export const EXPLORE_LINK = { text: "New to the numbers?", link: "F1 data, explained" };
