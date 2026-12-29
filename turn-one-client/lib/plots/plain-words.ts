import type { PlotExplainer } from "./types";

type Words = Pick<PlotExplainer, "whatItShows" | "howToRead">;

/** What the plots without an explainer of their own show, in plain words. The generator says it before there is a chart. */
const WORDS: Record<string, Words> = {
  lap_distribution_candlestick: {
    whatItShows: "How steady each driver was: where most of their laps fell, and how far the rest strayed.",
    howToRead: ["The box holds the middle half of the laps; the line in it is the typical one.", "A short box is a driver who does the same lap again and again. Lower is quicker."],
  },
  theoretical_best: {
    whatItShows: "The lap each driver would have had with their best three sectors in one lap.",
    howToRead: ["The gap between the two points is time left on the table.", "No gap means the best lap had all three best sectors in it."],
  },
  track_evolution: {
    whatItShows: "The best lap so far, minute by minute, while the track picks up grip.",
    howToRead: ["Every step down is a new best lap.", "Put it beside the track temperature to see what helped."],
  },
  corner_duel: {
    whatItShows: "Two fastest laps against each other: who gains where, and with which pedal.",
    howToRead: ["The gap line shows who is gaining, corner by corner.", "The speed lines under it say why: later on the brakes, or earlier on the throttle."],
  },
  teammate_battle: {
    whatItShows: "Team mates over the season: who finished ahead, and who qualified ahead.",
    howToRead: ["The same car on both sides, so the split is about the drivers.", "The further the split is from the middle, the clearer the winner."],
  },
  session_weather: {
    whatItShows: "Air, track, wind and rain through the session, with the flags and the messages of race control.",
    howToRead: ["A track that cools down brings grip back to soft tyres.", "Rain and safety cars are marked where they happened."],
  },
  track_map: {
    whatItShows: "The circuit, coloured by what the car did on a fastest lap.",
    howToRead: ["Pick speed, gear or the brakes for the colour.", "Changes of colour close together are a hard piece of track."],
  },
  position_changes: {
    whatItShows: "Everybody's place on every lap, from the grid to the flag.",
    howToRead: ["A line going up is a driver gaining places.", "Drops together around the same lap are pit stops."],
  },
  race_gaps: {
    whatItShows: "How far everybody was from the leader, lap by lap.",
    howToRead: ["A line falling away is a driver losing time.", "A jump down is a pit stop; a sudden bunch is a safety car."],
  },
  tyre_degradation: {
    whatItShows: "How lap times slow down as each tyre gets older.",
    howToRead: ["Each point is a lap, by the age of the tyre it was driven on.", "A steeper slope is a tyre that goes off sooner."],
  },
  pit_strategy: {
    whatItShows: "Who stopped when, for which tyre, and who gained by it.",
    howToRead: ["Each point is a stop, in the colour of the tyre that went on.", "Stopping a few laps before a rival is an undercut."],
  },
  race_pace_heatmap: {
    whatItShows: "Every lap of every driver against the typical pace of that lap.",
    howToRead: ["Green laps are quicker than the field, red ones slower.", "A row that turns red is a driver running out of tyres."],
  },
  race_story: {
    whatItShows: "The whole race in one chart: the gaps, the stops and the moments that turned it.",
    howToRead: ["Follow one line from left to right to read one driver's race.", "The upright lines mark what happened to everybody."],
  },
  form_guide: {
    whatItShows: "Who was getting better and who was fading, race after race.",
    howToRead: ["The line is an average over the last few races, so one bad day doesn't hide the trend.", "Higher is better."],
  },
  driver_radar_season: {
    whatItShows: "Several sides of a driver over a season, on one shape.",
    howToRead: ["Each corner is one quality; further out is better.", "Lay a few drivers over each other to see where they differ."],
  },
  driver_radar_career: {
    whatItShows: "The same shape, over several seasons.",
    howToRead: ["Pick the seasons below.", "Each corner is one quality; further out is better."],
  },
  driver_radar_session: {
    whatItShows: "How a driver did in one session, from one lap to long runs.",
    howToRead: ["Each corner is one quality; further out is better.", "It is measured against the others of the same session."],
  },
};

export const plainWords = (plot: { key: string; description: string; explainer?: PlotExplainer }): Words =>
  plot.explainer ?? WORDS[plot.key] ?? { whatItShows: `${plot.description}.`, howToRead: [] };
