function seconds(clock: string): number {
  const parts = clock.split(":").map(Number);
  if (parts.length < 2 || parts.length > 3 || parts.some(Number.isNaN)) return 0;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

/**
 * What is left of a session. The feed says what was left at `clockUtc`; without that moment, the count
 * starts when the figure arrived (`since`) and only while the clock runs.
 */
export function secondsLeft(remaining: string, clockUtc: string | undefined, since: number, now: number, isRunning: boolean): number {
  const from = clockUtc ? new Date(clockUtc).getTime() : isRunning ? since : now;
  return Math.max(0, seconds(remaining) - (now - from) / 1000);
}

export function clockText(left: number): string {
  const s = Math.max(0, Math.round(left));
  const two = (n: number) => String(n).padStart(2, "0");
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
