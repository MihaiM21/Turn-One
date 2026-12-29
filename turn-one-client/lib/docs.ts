/** Words on the Docs page of the app. Only what a driver can use today: anything planned is on the Product page. */

export interface DocsRow {
  name: string;
  text: string;
  href?: string;
}

export const DOCS = {
  title: "How Turn One works",
  text: "Turn One Link records your laps on your PC. Here you see where the time went.",
};

/** In the order of the menu. */
export const DOCS_PAGES: DocsRow[] = [
  { name: "Home", href: "/dashboard", text: "Your last session, and the one corner to look at first." },
  { name: "Laps", href: "/simracing/sessions", text: "Every session you drove. Open a lap to see what each corner cost, next to your best one." },
  { name: "Analysis", href: "/simracing/analysis", text: "Laps from different sessions on one axis." },
  { name: "Live", href: "/simracing/live", text: "The gap to your best lap while you drive, where you are on the track, your pedals and your tyres." },
  { name: "Leaderboards", href: "/simracing/leaderboards", text: "The best valid laps on each track, and who is just ahead of you. A valid lap goes on by itself." },
  { name: "Calendar", href: "/schedule", text: "Every Formula 1 session of 2027 in your own time, and how long is left. Add it to your phone’s calendar." },
  { name: "F1 Archive", href: "/f1", text: "Results and telemetry from race weekends since 2025. A new session joins once its data is complete." },
  { name: "Overlays", href: "/simracing/streamer", text: "Cockpit, lap timer and leaderboard for OBS. Part of Pro." },
  { name: "Turn One Link", href: "/link", text: "The computers that record for you, and when each sim was last driven." },
  { name: "Settings", href: "/settings", text: "How much to show, your units, and who can see your laps." },
];

export const DOCS_LEVELS = "A level opens a set of panels on every page. Open or close any panel from there; it stays that way. All of it is free for your own laps.";

export const DOCS_KEYS: DocsRow[] = [
  { name: "Ctrl K", text: "Search for a page, a session or a corner" },
  { name: "1 to 4", text: "Change the level" },
  { name: "← →", text: "In a lap: the corner before and after" },
  { name: "Esc", text: "In a lap: let go of the corner" },
];
