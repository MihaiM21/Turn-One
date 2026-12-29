"use client"

import { buttonClass } from "@/components/workbench/button"
import { Select } from "@/components/workbench/select"
import { getSessionCode, type F1Event, type F1Session } from "@/lib/plots/session-utils"
import type { PlotScope } from "@/lib/plots/types"

import { wideSelect, withCurrent } from "./options"

type EventDateFields = { start_date?: string; date?: string; event_date?: string; session_date?: string }
type SessionDateFields = { end_date?: string; start_date?: string; date?: string; session_date?: string }

type RaceSessionPanelProps = {
  years: string[]
  selectedYear: string
  onYearChange: (year: string) => void
  events: F1Event[]
  selectedEventName: string
  onEventChange: (eventName: string) => void
  sessions: F1Session[]
  selectedSession: string
  onSessionChange: (sessionCode: string) => void
  /** Anything but "session" hides the GP/session pickers; "career" also hides the year. */
  scope?: PlotScope
  /** Hide events/sessions that haven't started yet (user-facing generator). */
  filterToFinished?: boolean
  onRefresh?: () => void
  isRefreshing?: boolean
  onUseLatestRace?: () => void
  isResolvingLatestRace?: boolean
}

export function RaceSessionPanel({
  years,
  selectedYear,
  onYearChange,
  events,
  selectedEventName,
  onEventChange,
  sessions,
  selectedSession,
  onSessionChange,
  scope = "session",
  filterToFinished = false,
  onRefresh,
  isRefreshing = false,
  onUseLatestRace,
  isResolvingLatestRace = false,
}: RaceSessionPanelProps) {
  const now = new Date().getTime()
  const shownEvents = (() => {
    if (!filterToFinished) return events
    const dated = events.filter((e) => {
      const d = e as EventDateFields
      const raw = d.start_date || d.date || d.event_date || d.session_date
      const t = raw ? new Date(raw).getTime() : NaN
      return Number.isFinite(t) && t <= now
    })
    return dated.length > 0 ? dated : events
  })()
  const shownSessions = (() => {
    if (!filterToFinished) return sessions
    const filtered = sessions.filter((s) => {
      const d = s as SessionDateFields
      const raw = d.end_date || d.start_date || d.date || d.session_date
      return !raw || new Date(raw).getTime() <= now
    })
    return filtered.length > 0 ? filtered : sessions
  })()

  const eventOptions = shownEvents.map((event) => {
    const isDuplicate = shownEvents.filter((e) => e.name === event.name).length > 1
    return { value: event.official_name || event.name, label: (isDuplicate && event.official_name) || event.name }
  })
  // Two sessions of a testing week can share a code, and picking either asks for the same data.
  const sessionOptions = [...new Map(shownSessions.map((s) => [getSessionCode(s.name, s.type, s.number), s.name]))].map(([value, label]) => ({ value, label }))
  const hasRace = scope === "session"

  return (
    <div className="flex flex-col gap-1.5 px-edge pb-3 pt-0.5">
      {scope === "season" ? <p className="leading-snug text-ink-mid">This plot covers a whole season, so there is no race to pick.</p> : null}
      {scope === "career" ? <p className="leading-snug text-ink-mid">This plot covers several seasons. Pick them below.</p> : null}
      {scope === "career" ? null : (
        <Select label="Season" value={selectedYear} options={years.map((y) => ({ value: y, label: y }))} onChange={onYearChange} className={wideSelect} />
      )}
      {hasRace ? (
        <>
          <Select label="Grand Prix" value={selectedEventName} options={withCurrent(eventOptions, selectedEventName)} onChange={onEventChange} className={wideSelect} />
          <Select label="Session" value={selectedSession} options={withCurrent(sessionOptions, selectedSession)} onChange={onSessionChange} className={wideSelect} />
          {onUseLatestRace || onRefresh ? (
            <div className="flex flex-wrap gap-1.5">
              {onUseLatestRace ? (
                <button type="button" onClick={onUseLatestRace} disabled={!shownEvents.length || isResolvingLatestRace} className={buttonClass}>
                  {isResolvingLatestRace ? "Finding the latest race …" : "Latest race"}
                </button>
              ) : null}
              {onRefresh ? (
                <button type="button" onClick={onRefresh} disabled={isRefreshing} className={buttonClass}>
                  {isRefreshing ? "Refreshing …" : "Refresh the list"}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
