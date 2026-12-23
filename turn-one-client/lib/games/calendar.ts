export interface Session {
  name: string;
  startTime: Date;
  endTime: Date;
}

export interface Weekend {
  raceId?: string;
  grandPrix: string;
  circuit: string;
  country: string;
  cancelled?: boolean;
  sessions: Session[];
}

export type SessionState = "done" | "live" | "ahead";

export const sessionState = (session: Session, now: Date): SessionState => (now > session.endTime ? "done" : now >= session.startTime ? "live" : "ahead");

/** The session that runs now, or else the next one to start. */
export function nextSession<W extends Weekend>(weekends: W[], now: Date): { weekend: W; session: Session } | null {
  const open = weekends.filter((w) => !w.cancelled);
  for (const state of ["live", "ahead"] as const) {
    for (const weekend of open) {
      const session = weekend.sessions.find((s) => sessionState(s, now) === state);
      if (session) return { weekend, session };
    }
  }
  return null;
}

export interface RaceToPredict {
  raceId: string;
  name: string;
  circuit: string;
  country: string;
  start: Date;
}

/** The next five races that haven't started. */
export function racesAhead(weekends: (Weekend & { raceId: string })[], now: Date): RaceToPredict[] {
  return weekends
    .flatMap((w) => {
      const race = w.sessions.find((s) => s.name === "Race");
      return race && !w.cancelled && race.startTime > now ? [{ raceId: w.raceId, name: w.grandPrix, circuit: w.circuit, country: w.country, start: race.startTime }] : [];
    })
    .slice(0, 5);
}

/** `2 d 04 h 12 min 09 s` */
export function countdown(to: Date, now: Date): string {
  const total = Math.max(0, Math.floor((to.getTime() - now.getTime()) / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const days = Math.floor(total / 86400);
  return `${days ? `${days} d ` : ""}${two(Math.floor((total % 86400) / 3600))} h ${two(Math.floor((total % 3600) / 60))} min ${two(total % 60)} s`;
}
