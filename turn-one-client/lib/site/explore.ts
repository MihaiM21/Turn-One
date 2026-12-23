import { getSessionCode, type F1Event, type F1Session } from "@/lib/plots/session-utils";

export const EXPLORE = {
  title: "F1 data, explained",
  text: "Pick a question. We show the chart that answers it, and how to read it.",
  questions: "Pick a question",
  change: "Change race or session",
  hide: "Hide race and session",
  latest: "Use latest race",
  findingLatest: "Finding latest race…",
  refresh: "Refresh the list",
  refreshing: "Refreshing…",
  howToRead: "How to read this",
  loading: "Loading the data…",
  noData: "No data for this session",
  paywall:
    "Sessions after mid-October 2026 can't be analysed: F1's timing data now requires a paid F1 TV login. Earlier sessions are in the archive.",
  unavailable: "Service temporarily unavailable",
  empty: "Nothing to show here",
  failed: "Could not load this chart",
  otherDriver: "Not every driver has data for every session. Try a different driver.",
  retry: "Try again",
  generator: "Open in the full generator",
  chartTypes: (count: number) => `The full generator has ${count} chart types.`,
};

const EVENT_DATES = ["start_date", "date", "event_date", "session_date"] as const;
const SESSION_DATES = ["end_date", "start_date", "date", "session_date"] as const;

function dateOf(item: Record<string, unknown>, keys: readonly string[]): string | undefined {
  return keys.map((key) => item[key]).find((v): v is string => typeof v === "string" && v !== "");
}

/** Grands Prix that have started, to pick from. All of them when none says when it was. */
export function eventOptions(events: F1Event[], now: number) {
  const started = events.filter((e) => Date.parse(dateOf(e, EVENT_DATES) ?? "") <= now);
  const shown = started.length > 0 ? started : events;
  return shown.map((event) => {
    const isTwice = shown.filter((e) => e.name === event.name).length > 1;
    return { value: event.official_name || event.name, label: (isTwice && event.official_name) || event.name };
  });
}

/** Sessions that are over, to pick from. A session without a date counts as over. */
export function sessionOptions(sessions: F1Session[], now: number) {
  const over = sessions.filter((s) => {
    const date = dateOf(s, SESSION_DATES);
    return !date || Date.parse(date) <= now;
  });
  return (over.length > 0 ? over : sessions).map((s) => ({ value: getSessionCode(s.name, s.type, s.number), label: s.name }));
}
