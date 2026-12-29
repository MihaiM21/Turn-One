import type { ChannelId } from "@/lib/lap/channels";

import type { Layout } from "./layout";

/** The panels of a lap. */
export type LapPanelId = "losses" | "track" | "traces" | "corners" | "laps" | "pedals" | "gears" | "grip" | "braking";

/** Panels only a lap of your own has, closed at every level to begin with. */
export type ExtraPanelId = "coach" | "session";

export type PanelId = LapPanelId | ExtraPanelId;

export const PANEL_NAMES: Record<PanelId, string> = {
  losses: "Where the time went",
  track: "Track",
  traces: "Traces",
  laps: "Laps",
  corners: "Corners",
  braking: "Braking zones",
  grip: "Grip used",
  pedals: "Pedal use",
  gears: "Time in each gear",
  coach: "Coach",
  session: "Session",
};

export const PANEL_IDS = Object.keys(PANEL_NAMES) as PanelId[];
export const EXTRA_PANEL_IDS: readonly ExtraPanelId[] = ["coach", "session"];

export type LevelId = "new" | "intermediate" | "advanced" | "expert";

export interface Level {
  id: LevelId;
  name: string;
  description: string;
  channels: ChannelId[];
  layout: Layout<LapPanelId>;
}

const row = <Id extends string>(...parts: [share: number, layout: Layout<Id>][]): Layout<Id> => ({ split: "row", parts: parts.map(([share, layout]) => ({ share, layout })) });
const column = <Id extends string>(...parts: [share: number, layout: Layout<Id>][]): Layout<Id> => ({
  split: "column",
  parts: parts.map(([share, layout]) => ({ share, layout })),
});

/**
 * How much of a lap to show. Every level is free for a driver's own laps, and a level is only where you
 * start: each panel and each trace can be switched on its own.
 */
export const LEVELS: Level[] = [
  {
    id: "new",
    name: "New",
    description: "Where you lost time, and what to do about it",
    channels: ["speed"],
    layout: row([0.4, "losses"], [0.6, column([0.6, "track"], [0.4, "traces"])]),
  },
  {
    id: "intermediate",
    name: "Intermediate",
    description: "Adds the gap, the pedals and your other laps",
    channels: ["gap", "speed", "throttle", "brake"],
    layout: row([0.34, column([0.72, "losses"], [0.28, "laps"])], [0.66, column([0.46, "track"], [0.54, "traces"])]),
  },
  {
    id: "advanced",
    name: "Advanced",
    description: "Traces first, with every corner measured",
    channels: ["gap", "speed", "throttle", "brake", "gear"],
    layout: row([0.62, "traces"], [0.38, column([0.4, "track"], [0.44, "corners"], [0.16, "laps"])]),
  },
  {
    id: "expert",
    name: "Expert",
    description: "Everything Turn One can work out from a lap",
    channels: ["gap", "speed", "throttle", "brake", "gear", "longitudinalG", "lateralG"],
    layout: row(
      [0.5, "traces"],
      [0.29, column([0.34, "track"], [0.36, "corners"], [0.3, "braking"])],
      [0.21, column([0.31, "grip"], [0.24, "pedals"], [0.26, "gears"], [0.19, "laps"])],
    ),
  },
];

export const levelNamed = (id: LevelId): Level => LEVELS.find((l) => l.id === id)!;

export type HomePanelId = "last" | "track" | "sessions" | "rivals" | "times" | "link" | "f1";

export const HOME_PANELS: Record<HomePanelId, string> = {
  last: "Last session",
  track: "Track",
  sessions: "Sessions",
  rivals: "Next driver ahead",
  times: "Lap times",
  link: "Turn One Link",
  f1: "Last F1 session",
};

export const HOME_LAYOUTS: Record<LevelId, Layout<HomePanelId>> = {
  new: row<HomePanelId>([0.42, column<HomePanelId>([0.46, "last"], [0.54, "track"])], [0.58, "sessions"]),
  intermediate: row<HomePanelId>(
    [0.38, column<HomePanelId>([0.42, "last"], [0.58, "track"])],
    [0.62, column<HomePanelId>([0.58, "sessions"], [0.42, "rivals"])],
  ),
  advanced: row<HomePanelId>(
    [0.32, column<HomePanelId>([0.4, "last"], [0.6, "track"])],
    [0.68, column<HomePanelId>([0.52, "sessions"], [0.48, row<HomePanelId>([0.55, "times"], [0.45, "rivals"])])],
  ),
  expert: row<HomePanelId>(
    [0.27, column<HomePanelId>([0.36, "last"], [0.44, "track"], [0.2, "link"])],
    [0.73, column<HomePanelId>([0.52, "sessions"], [0.48, row<HomePanelId>([0.55, "times"], [0.45, "rivals"])])],
  ),
};

/** For who drives and follows the races: the last session beside their own. */
export const HOME_LAYOUTS_BOTH = Object.fromEntries(
  Object.entries(HOME_LAYOUTS).map(([level, layout]) => [level, { split: "row", parts: [{ share: 0.74, layout }, { share: 0.26, layout: "f1" }] }]),
) as Record<LevelId, Layout<HomePanelId>>;

export type LapsPanelId = "sessions" | "laps" | "times";

export const LAPS_PANELS: Record<LapsPanelId, string> = { sessions: "Sessions", laps: "Laps in this session", times: "Lap times" };

export const LAPS_LAYOUTS: Record<LevelId, Layout<LapsPanelId>> = {
  new: row<LapsPanelId>([0.55, "sessions"], [0.45, "laps"]),
  intermediate: row<LapsPanelId>([0.58, "sessions"], [0.42, column<LapsPanelId>([0.6, "laps"], [0.4, "times"])]),
  advanced: row<LapsPanelId>([0.6, "sessions"], [0.4, column<LapsPanelId>([0.6, "laps"], [0.4, "times"])]),
  expert: row<LapsPanelId>([0.62, "sessions"], [0.38, column<LapsPanelId>([0.55, "laps"], [0.45, "times"])]),
};

export type LivePanelId = "gap" | "track" | "inputs" | "lap" | "grip" | "car" | "tyres";

export const LIVE_PANELS: Record<LivePanelId, string> = {
  gap: "Gap to your best",
  track: "Track",
  inputs: "Last 12 seconds",
  lap: "This lap",
  grip: "Grip used",
  car: "Car",
  tyres: "Tyres and brakes",
};

export const LIVE_LAYOUTS: Record<LevelId, Layout<LivePanelId>> = {
  new: column<LivePanelId>([0.42, "gap"], [0.58, "track"]),
  intermediate: column<LivePanelId>([0.36, "gap"], [0.64, row<LivePanelId>([0.55, "track"], [0.45, "inputs"])]),
  advanced: column<LivePanelId>([0.34, "gap"], [0.66, row<LivePanelId>([0.42, "track"], [0.34, "inputs"], [0.24, "lap"])]),
  expert: column<LivePanelId>(
    [0.3, "gap"],
    [0.7, row<LivePanelId>([0.36, "track"], [0.36, "inputs"], [0.28, column<LivePanelId>([0.5, "lap"], [0.5, "grip"])])],
  ),
};

export type BoardsPanelId = "board" | "you" | "totals";

export const BOARDS_PANELS: Record<BoardsPanelId, string> = { board: "Lap times", you: "You and the driver ahead", totals: "All-time totals" };

export const BOARDS_LAYOUTS: Record<LevelId, Layout<BoardsPanelId>> = {
  new: row<BoardsPanelId>([0.66, "board"], [0.34, "you"]),
  intermediate: row<BoardsPanelId>([0.68, "board"], [0.32, "you"]),
  advanced: row<BoardsPanelId>([0.66, "board"], [0.34, column<BoardsPanelId>([0.55, "you"], [0.45, "totals"])]),
  expert: row<BoardsPanelId>([0.66, "board"], [0.34, column<BoardsPanelId>([0.5, "you"], [0.5, "totals"])]),
};

/** For a page with the same panels at every level: there a level only changes the size of the text. */
const always = <Id extends string>(layout: Layout<Id>): Record<LevelId, Layout<Id>> => ({ new: layout, intermediate: layout, advanced: layout, expert: layout });

export type SettingsPanelId = "level" | "units" | "privacy" | "focus";

export const SETTINGS_PANELS: Record<SettingsPanelId, string> = { focus: "What comes first", level: "How much to show", units: "Units", privacy: "Who can see your laps" };

export const SETTINGS_LAYOUTS = always(
  row<SettingsPanelId>([0.62, column<SettingsPanelId>([0.24, "focus"], [0.76, "level"])], [0.38, column<SettingsPanelId>([0.3, "units"], [0.7, "privacy"])]),
);

export type ComputersPanelId = "computers" | "sims";

export const COMPUTERS_PANELS: Record<ComputersPanelId, string> = { computers: "Computers", sims: "Sims" };

export const COMPUTERS_LAYOUTS = always(row<ComputersPanelId>([0.46, "computers"], [0.54, "sims"]));

export type DriverPanelId = "bests" | "visible";

export const DRIVER_PANELS: Record<DriverPanelId, string> = { bests: "Personal bests", visible: "Who can see this" };

export const DRIVER_LAYOUTS = always(row<DriverPanelId>([0.68, "bests"], [0.32, "visible"]));

/** Somebody else's page: what they let others see is theirs to know. */
export const OTHER_DRIVER_LAYOUTS = always<"bests">("bests");

export type OverlaysPanelId = "sources" | "links";

export const OVERLAYS_PANELS: Record<OverlaysPanelId, string> = { sources: "Browser sources for OBS", links: "Links" };

export const OVERLAYS_LAYOUTS = always(row<OverlaysPanelId>([0.66, "sources"], [0.34, "links"]));

export type RewardsPanelId = "balance" | "earn";

export const REWARDS_PANELS: Record<RewardsPanelId, string> = { balance: "Coins and level", earn: "Earn and spend" };

export const REWARDS_LAYOUTS = always(row<RewardsPanelId>([0.64, "balance"], [0.36, "earn"]));

export type AdminLapsPanelId = "laps" | "lap" | "uploads";

export const ADMIN_LAPS_PANELS: Record<AdminLapsPanelId, string> = { laps: "All laps", lap: "Lap", uploads: "Lost uploads" };

export const ADMIN_LAPS_LAYOUTS = always(row<AdminLapsPanelId>([0.68, "laps"], [0.32, column<AdminLapsPanelId>([0.68, "lap"], [0.32, "uploads"])]));

export type BackupsPanelId = "backups" | "bring" | "sources";

export const BACKUPS_PANELS: Record<BackupsPanelId, string> = { backups: "Backups", bring: "Bring data in", sources: "What goes in" };

export const BACKUPS_LAYOUTS = always(row<BackupsPanelId>([0.62, "backups"], [0.38, column<BackupsPanelId>([0.55, "bring"], [0.45, "sources"])]));

export type AnalysisPanelId = "laps" | "traces" | "track" | "corners";

export const ANALYSIS_PANELS: Record<AnalysisPanelId, string> = { laps: "Laps to compare", traces: "Traces", track: "Track", corners: "Corners" };

export const ANALYSIS_LAYOUTS: Record<LevelId, Layout<AnalysisPanelId>> = {
  new: row<AnalysisPanelId>([0.36, column<AnalysisPanelId>([0.5, "laps"], [0.5, "track"])], [0.64, "traces"]),
  intermediate: row<AnalysisPanelId>([0.34, column<AnalysisPanelId>([0.5, "laps"], [0.5, "track"])], [0.66, "traces"]),
  advanced: row<AnalysisPanelId>([0.3, column<AnalysisPanelId>([0.5, "laps"], [0.5, "track"])], [0.7, column<AnalysisPanelId>([0.66, "traces"], [0.34, "corners"])]),
  expert: row<AnalysisPanelId>([0.28, column<AnalysisPanelId>([0.5, "laps"], [0.5, "track"])], [0.72, column<AnalysisPanelId>([0.66, "traces"], [0.34, "corners"])]),
};

export type CoachPanelId = "about" | "tips" | "chat";

export const COACH_PANELS: Record<CoachPanelId, string> = { about: "What to look at", tips: "Tips", chat: "Ask the coach" };

export const COACH_LAYOUTS = always(row<CoachPanelId>([0.42, column<CoachPanelId>([0.32, "about"], [0.68, "tips"])], [0.58, "chat"]));

export type SpectatePanelId = "streams";

export const SPECTATE_PANELS: Record<SpectatePanelId, string> = { streams: "Driving now" };

export const SPECTATE_LAYOUTS = always<SpectatePanelId>("streams");

export type SetupPanelId = "get" | "steps" | "needs" | "games";

export const SETUP_PANELS: Record<SetupPanelId, string> = { get: "Get Turn One Link", steps: "Your first lap", needs: "Before you start", games: "Setting up each sim" };

export const SETUP_LAYOUTS = always(row<SetupPanelId>([0.54, column<SetupPanelId>([0.42, "get"], [0.58, "steps"])], [0.46, column<SetupPanelId>([0.44, "needs"], [0.56, "games"])]));

export type BetaPanelId = "form" | "about";

export const BETA_PANELS: Record<BetaPanelId, string> = { form: "Apply for the closed beta", about: "What it is" };

export const BETA_LAYOUTS = always(row<BetaPanelId>([0.6, "form"], [0.4, "about"]));

export type AccountPanelId = "profile" | "plan" | "password";

export const ACCOUNT_PANELS: Record<AccountPanelId, string> = { profile: "Profile", plan: "Plan", password: "Password" };

export const ACCOUNT_LAYOUTS = always(row<AccountPanelId>([0.56, "profile"], [0.44, column<AccountPanelId>([0.5, "plan"], [0.5, "password"])]));

export type NotificationsPanelId = "list";

export const NOTIFICATIONS_PANELS: Record<NotificationsPanelId, string> = { list: "Notifications" };

export const NOTIFICATIONS_LAYOUTS = always<NotificationsPanelId>("list");

export type GamesPanelId = "predict" | "trivia" | "mine" | "standings" | "stats";

export const GAMES_PANELS: Record<GamesPanelId, string> = { predict: "Predict a race", trivia: "Trivia", mine: "Your predictions", standings: "Standings", stats: "Your numbers" };

export const GAMES_LAYOUTS = always(row<GamesPanelId>([0.4, "predict"], [0.33, column<GamesPanelId>([0.5, "trivia"], [0.5, "mine"])], [0.27, column<GamesPanelId>([0.62, "standings"], [0.38, "stats"])]));

export type WeekPanelId = "next" | "picks";

export const WEEK_PANELS: Record<WeekPanelId, string> = { next: "Next race", picks: "Your predictions" };

export const WEEK_LAYOUTS = always(row<WeekPanelId>([0.54, "next"], [0.46, "picks"]));

export type StorePanelId = "packs" | "history";

export const STORE_PANELS: Record<StorePanelId, string> = { packs: "Tokens for coins", history: "What you bought" };

export const STORE_LAYOUTS = always(row<StorePanelId>([0.6, "packs"], [0.4, "history"]));

export type TimingPanelId = "timing" | "track" | "weather" | "control" | "radio";

export const TIMING_PANELS: Record<TimingPanelId, string> = { timing: "Timing", track: "Track", weather: "Weather", control: "Race control", radio: "Team radio" };

export const TIMING_LAYOUTS = always(row<TimingPanelId>([0.62, "timing"], [0.38, column<TimingPanelId>([0.36, "track"], [0.16, "weather"], [0.28, "control"], [0.2, "radio"])]));

export type CalendarPanelId = "next" | "weekend" | "season";

export const CALENDAR_PANELS: Record<CalendarPanelId, string> = { next: "Next session", weekend: "Timetable", season: "2027 season" };

export const CALENDAR_LAYOUTS = always(row<CalendarPanelId>([0.46, column<CalendarPanelId>([0.27, "next"], [0.73, "weekend"])], [0.54, "season"]));

export type F1PanelId = "next" | "result" | "speeds" | "drivers" | "teams" | "best" | "plots";

export const F1_PANELS: Record<F1PanelId, string> = {
  next: "Next session",
  result: "Result",
  speeds: "Top speeds, km/h",
  drivers: "Drivers’ championship",
  teams: "Constructors’ championship",
  best: "Best laps",
  plots: "Make a plot",
};

export const F1_LAYOUTS = always(
  row<F1PanelId>(
    [0.32, column<F1PanelId>([0.2, "next"], [0.8, "result"])],
    [0.68, column<F1PanelId>([0.52, row<F1PanelId>([0.54, "speeds"], [0.46, "drivers"])], [0.48, row<F1PanelId>([0.54, "plots"], [0.46, "teams"])])],
  ),
);

export type GeneratorPanelId = "plot" | "setup" | "chart";

export const GENERATOR_PANELS: Record<GeneratorPanelId, string> = { plot: "Plot", setup: "What goes in it", chart: "Chart" };

export const GENERATOR_LAYOUTS = always(row<GeneratorPanelId>([0.22, "plot"], [0.28, "setup"], [0.5, "chart"]));

export type AdminPanelPanelId = "people" | "person" | "numbers" | "pages";

export const ADMIN_PANEL_PANELS: Record<AdminPanelPanelId, string> = { people: "Accounts", person: "Account", numbers: "Numbers", pages: "Pages" };

export const ADMIN_PANEL_LAYOUTS = always(row<AdminPanelPanelId>([0.64, "people"], [0.36, column<AdminPanelPanelId>([0.5, "person"], [0.2, "numbers"], [0.3, "pages"])]));

export type AdminBetaPanelId = "applications" | "application";

export const ADMIN_BETA_PANELS: Record<AdminBetaPanelId, string> = { applications: "Applications", application: "Application" };

export const ADMIN_BETA_LAYOUTS = always(row<AdminBetaPanelId>([0.66, "applications"], [0.34, "application"]));

export type AdminCatalogPanelId = "tracks" | "cars";

export const ADMIN_CATALOG_PANELS: Record<AdminCatalogPanelId, string> = { tracks: "New tracks", cars: "New cars" };

export const ADMIN_CATALOG_LAYOUTS = always(row<AdminCatalogPanelId>([0.5, "tracks"], [0.5, "cars"]));

export type AdminMediaPanelId = "pictures" | "picture";

export const ADMIN_MEDIA_PANELS: Record<AdminMediaPanelId, string> = { pictures: "Pictures", picture: "Picture" };

export const ADMIN_MEDIA_LAYOUTS = always(row<AdminMediaPanelId>([0.68, "pictures"], [0.32, "picture"]));

export type AdminNotificationsPanelId = "sent" | "write";

export const ADMIN_NOTIFICATIONS_PANELS: Record<AdminNotificationsPanelId, string> = { sent: "Sent", write: "Write one" };

export const ADMIN_NOTIFICATIONS_LAYOUTS = always(row<AdminNotificationsPanelId>([0.6, "sent"], [0.4, "write"]));

export type AdminPredictionsPanelId = "races" | "results";

export const ADMIN_PREDICTIONS_PANELS: Record<AdminPredictionsPanelId, string> = { races: "Races", results: "Results" };

export const ADMIN_PREDICTIONS_LAYOUTS = always(row<AdminPredictionsPanelId>([0.42, "races"], [0.58, "results"]));

export type AdminTriviaPanelId = "questions" | "question";

export const ADMIN_TRIVIA_PANELS: Record<AdminTriviaPanelId, string> = { questions: "Questions", question: "Question" };

export const ADMIN_TRIVIA_LAYOUTS = always(row<AdminTriviaPanelId>([0.62, "questions"], [0.38, "question"]));

export type AdminUsagePanelId = "days" | "requests" | "numbers" | "plots" | "drivers";

export const ADMIN_USAGE_PANELS: Record<AdminUsagePanelId, string> = { days: "Tokens used each day", requests: "Requests", numbers: "Numbers", plots: "Most used plots", drivers: "Who uses the most" };

export const ADMIN_USAGE_LAYOUTS = always(row<AdminUsagePanelId>([0.6, column<AdminUsagePanelId>([0.4, "days"], [0.6, "requests"])], [0.4, column<AdminUsagePanelId>([0.26, "numbers"], [0.37, "plots"], [0.37, "drivers"])]));
