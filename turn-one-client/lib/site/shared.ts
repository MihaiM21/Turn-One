import { SIMS } from "@/lib/simracing/sims";
import { SOCIAL_LINKS } from "@/lib/social-links";

/** Words more than one public page uses. The rest is in a file per page. */

export const JOIN = "Join the beta";

/** The last thing on a page. */
export const END = {
  title: "Lights out in January",
  text: "The closed beta takes 20 to 50 drivers from January 2027. Tell us your sims and your setup, and the answer shows up in your dashboard.",
};

/** Link serves this screen itself, to phones on the same network (`Content/phone-dash.html` in its repo). */
export const PHONE = {
  title: "Put your phone beside the wheel",
  text: "Scan the code in Turn One Link and your phone shows the gap to your best, live. Red while you’re losing time, green while you’re gaining it. You’ll feel the colour before you read the number.",
};

export const MAKE = {
  title: "What we make",
  items: [
    { name: "Turn One", text: "Read your laps: where the time went, corner by corner", href: "/features", scene: "profile" as const },
    { name: "Turn One Link", text: "Records every lap you drive, on your own PC", href: "/download", scene: "hands" as const },
    { name: "T1API", text: "Timing, speed and telemetry from past F1 sessions, for developers", href: "https://docs.t1f1.com", scene: "plan" as const },
    { name: "The channel", text: "Films about how racing works, drawn like this page", href: SOCIAL_LINKS.youtube, scene: "bare" as const },
  ],
};

/** One line per game; F1 25 and its 2026 Season Pack are one game. */
const GAMES = [
  { name: "Assetto Corsa Competizione", id: "acc", more: "" },
  { name: "EA SPORTS F1 25", id: "f1_25", more: ", 2026 Season Pack included" },
  { name: "iRacing", id: "iracing", more: "" },
  { name: "Assetto Corsa", id: "ac", more: "" },
];

export const WORKS_WITH = {
  title: "Works with",
  rows: GAMES.map(({ name, id, more }) => {
    const sim = SIMS.find((s) => s.id === id)!;
    return {
      name,
      text: `${sim.experimental ? "Experimental: laps are recorded but don’t rank yet. " : ""}Reads ${sim.reads}${more}.`,
      note: sim.platforms.join(", "),
    };
  }),
};

export interface Question {
  question: string;
  answer: string;
}
