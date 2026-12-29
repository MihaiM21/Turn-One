// `qualifying-results-data` lists every session in its official order: a race by who finished where. The laps in it are
// each driver's best, so in a race the first row is the winner, not the quickest, and whoever was quicker has a gap of 0.

interface LapRow {
  LapTime: string
  LapTimeDelta: number
}

export const isQualifying = (code: string) => code === "Q" || code === "SQ"

/** "1:31.373" in seconds, null when it isn't a lap time. */
export function lapTimeSeconds(text: string): number | null {
  const [, minutes = "0", seconds] = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(text.trim()) ?? []
  return seconds === undefined ? null : Number(minutes) * 60 + Number(seconds)
}

/**
 * The quickest lap first, with the gap to it. Qualifying stays as it came: its order is the classification, and a lap
 * from Q1 can be quicker than the one that took pole.
 */
export function fastestFirst<T extends LapRow>(rows: T[], code: string): T[] {
  if (isQualifying(code)) return rows
  const timed = rows.flatMap((row) => {
    const seconds = lapTimeSeconds(row.LapTime)
    return seconds ? [{ row, seconds }] : []
  })
  const best = Math.min(...timed.map((t) => t.seconds))
  return timed.sort((a, b) => a.seconds - b.seconds).map(({ row, seconds }) => ({ ...row, LapTimeDelta: Math.round((seconds - best) * 1000) / 1000 }))
}
