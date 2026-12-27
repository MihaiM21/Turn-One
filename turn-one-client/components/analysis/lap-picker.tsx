"use client";

import { format } from "date-fns";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { buttonClass, linkClass, mainButtonClass } from "@/components/workbench/button";
import { Choice, Choices } from "@/components/workbench/choices";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { PanelNote, toolClass } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { useAnswer } from "@/hooks/use-answer";
import { usePlan } from "@/hooks/use-plan";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import { PLAN_FEATURES } from "@/lib/plan-features";
import { firstPair, lastTrack, makeReference, toggleLap, type Selection } from "@/lib/simracing/analysis-selection";
import { getMyTrackLaps, getMyTracks, getTrackProfile, reprocessLap } from "@/lib/simracing/api";
import { isPiece } from "@/lib/simracing/lap-choice";
import { carName, sessionKind } from "@/lib/simracing/names";
import type { LapOverlayDto, TrackLapListItemDto } from "@/lib/simracing/protocol";
import { simMeta } from "@/lib/simracing/sims";
import { cn } from "@/lib/utils";

import type { Series } from "./use-series";

const lapTime = (ms: number | null | undefined) => (ms && ms > 0 ? formatLapTime(ms) : null);

interface LapPickerProps {
  selection: Selection;
  onChange: (next: Selection) => void;
  overlay: LapOverlayDto | null;
  series: Series;
}

/** The track, the laps picked from it, and the laps there are to pick. */
export function LapPicker({ selection, onChange, overlay, series }: LapPickerProps) {
  const { trackId, refLapId, lapIds } = selection;
  const { features, loading: isPlanLoading } = usePlan();
  const { compareOthers, maxOverlayLaps: max } = features;

  const [car, setCar] = useState("");
  const [isValidOnly, setValidOnly] = useState(true);
  const [isPublicToo, setPublicToo] = useState(false);
  const [isFull, setFull] = useState(false);
  const [processing, setProcessing] = useState<ReadonlySet<string>>(new Set());
  const [refusal, setRefusal] = useState<string | null>(null);

  const tracks = useAnswer("tracks", getMyTracks);
  const track = tracks.data?.find((t) => t.profile.id === trackId) ?? null;
  // A link can point at a track you have no laps on.
  const profile = useAnswer(trackId && tracks.data && !track ? trackId : null, () => getTrackProfile(trackId!));
  const withPublic = compareOthers && isPublicToo;
  const laps = useAnswer(trackId && `${trackId} ${isValidOnly} ${car} ${withPublic}`, () =>
    getMyTrackLaps(trackId!, { valid: isValidOnly || undefined, car: car || undefined, includePublic: withPublic, limit: 200 }),
  );
  const found = laps.isStale ? undefined : laps.data?.items.filter((l) => !isPiece(l));
  const items = found && [...found].sort((a, b) => +new Date(b.sessionStartedAt) - +new Date(a.sessionStartedAt) || a.lapNumber - b.lapNumber);

  // Without a link the page opens on something to look at: the last track, and the two quickest laps there. Once.
  const isOpening = useRef(trackId === null && lapIds.length === 0);
  useEffect(() => {
    if (!isOpening.current) return;
    if (!trackId) {
      const start = tracks.data && lastTrack(tracks.data);
      if (start) onChange({ ...selection, trackId: start });
      else if (tracks.data) isOpening.current = false;
    } else if (found) {
      isOpening.current = false;
      const pair = firstPair(found);
      if (pair) onChange({ ...selection, ...pair });
    }
  }, [trackId, tracks.data, found, selection, onChange]);

  // A plan that ended mustn't leave more laps picked than it allows.
  useEffect(() => {
    if (!isPlanLoading && lapIds.length > max) onChange({ ...selection, lapIds: lapIds.slice(0, max) });
  }, [isPlanLoading, lapIds, max, onChange, selection]);

  const later = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => later.current.forEach(clearTimeout), []);

  const apply = (next: Selection | null) => {
    setFull(next === null);
    if (next) onChange(next);
  };

  async function process(lap: TrackLapListItemDto) {
    setRefusal(null);
    setProcessing((all) => new Set(all).add(lap.lapId));
    try {
      await reprocessLap(lap.sessionId, lap.lapNumber);
    } catch {
      setRefusal(`Lap ${lap.lapNumber} couldn’t be processed. Try again.`);
    }
    // The server needs a moment before the lap reads as processed.
    later.current.push(
      setTimeout(() => {
        laps.reload();
        setProcessing((all) => new Set([...all].filter((id) => id !== lap.lapId)));
      }, 3000),
    );
  }

  if (tracks.error) return <PanelNote>Your tracks didn’t load. Open the page again in a minute.</PanelNote>;
  if (!tracks.data) return <PanelNote>Loading your tracks…</PanelNote>;
  if (tracks.data.length === 0 && !trackId) {
    return (
      <>
        <PanelNote>No tracks recorded yet.</PanelNote>
        <div className="px-edge pb-3">
          <Link href="/simracing/download" className={mainButtonClass}>
            Get Turn One Link
          </Link>
        </div>
      </>
    );
  }

  const trackOptions = [
    { value: "", label: "Pick a track…" },
    ...(trackId && !track ? [{ value: trackId, label: profile.data?.displayName ?? "This track" }] : []),
    ...tracks.data.map((t) => ({
      value: t.profile.id,
      label: `${t.profile.displayName}, ${simMeta(t.profile.source)?.short ?? t.profile.source}, ${t.lapCount} laps, ${lapTime(t.bestLapMs) ?? "no time"}`,
    })),
  ];

  const picked = lapIds.map((id) => {
    const listed = items?.find((l) => l.lapId === id);
    const drawn = overlay?.laps.find((l) => l.lapId === id);
    const source = listed ?? drawn;
    return { id, number: source?.lapNumber, timeMs: source?.lapTimeMs, startedAt: source?.sessionStartedAt };
  });
  const referenceMs = picked.find((l) => l.id === refLapId)?.timeMs;
  const fastest = Math.min(...picked.map((l) => l.timeMs || Infinity));

  const columns: Column<TrackLapListItemDto>[] = [
    {
      title: "Lap",
      isName: true,
      value: (l) => l.lapNumber,
      cell: (l) => (
        <span className="inline-flex items-center gap-2">
          <Swatch color={lapIds.includes(l.lapId) ? series.colorOf(l.lapId) : null} />
          {l.lapNumber}
          {[l.kind === "Flying" ? null : l.kind.toLowerCase(), l.quality === "legacy" ? "low detail" : null, l.isMine ? null : l.driver || "public"].filter(Boolean).map((word) => (
            <span key={word} className="text-ink-dim">
              {word}
            </span>
          ))}
        </span>
      ),
    },
    { title: "Time", isLowFirst: true, value: (l) => l.lapTimeMs, cell: (l) => lapTime(l.lapTimeMs) ?? <None /> },
    ...[0, 1, 2].map(
      (i): Column<TrackLapListItemDto> => ({
        title: `S${i + 1}`,
        className: "@max-[560px]:hidden",
        cell: (l) => (l.sectorsMs[i] == null ? <None /> : (l.sectorsMs[i]! / 1000).toFixed(3)),
      }),
    ),
    {
      title: "Driven",
      value: (l) => +new Date(l.sessionStartedAt),
      cell: (l) => (
        <span className="text-ink-mid" title={[carName(l.car), sessionKind({ sessionKind: l.sessionKind })].filter(Boolean).join(", ")}>
          {format(new Date(l.sessionStartedAt), "d MMM yyyy")}
        </span>
      ),
    },
    {
      title: "Process",
      hideTitle: true,
      cell: (l) =>
        l.hasTelemetry ? null : (
          <button
            type="button"
            className={toolClass}
            disabled={processing.has(l.lapId)}
            aria-label={`Process lap ${l.lapNumber}, which has no traces yet`}
            onClick={(e) => {
              e.stopPropagation();
              void process(l);
            }}
          >
            {processing.has(l.lapId) ? "Processing…" : "Process"}
          </button>
        ),
    },
  ];

  return (
    <>
      <div className="px-edge pb-2.5">
        <Select
          label="Track"
          hideLabel
          value={trackId ?? ""}
          options={trackOptions}
          onChange={(id) => {
            setFull(false);
            setCar("");
            onChange({ trackId: id || null, refLapId: null, lapIds: [] });
          }}
          className="w-full [&>select]:w-full [&>select]:min-w-0 [&>select]:truncate"
        />
      </div>

      {picked.length ? (
        <ul aria-label="Picked laps" className="border-t border-panel-line pb-1">
          {picked.map((lap) => {
            const name = lap.number === undefined ? "Lap" : `Lap ${lap.number}`;
            // From the two times beside it. The trace stops at the last sample, a little before the line.
            const gap = lap.timeMs && referenceMs ? lap.timeMs - referenceMs : undefined;
            const isRef = lap.id === refLapId;
            return (
              <li key={lap.id} className="flex flex-wrap items-center gap-x-2.5 px-edge pt-1.5 font-figures">
                <Swatch color={series.colorOf(lap.id)} />
                <span className="font-semibold">{name}</span>
                <span className={cn(lap.timeMs === fastest && picked.length > 1 && "text-best-text")}>{lapTime(lap.timeMs) ?? <None />}</span>
                {isRef || gap === undefined ? null : <span className={Math.abs(gap) < 0.5 ? "text-ink-dim" : gap > 0 ? "text-lost" : "text-gained"}>{formatSigned(gap / 1000, 3)}</span>}
                <span className="ml-auto flex items-center gap-1">
                  <button type="button" className={toolClass} aria-pressed={isRef} aria-label={isRef ? `${name} is the reference` : `Measure against ${name}`} onClick={() => apply(makeReference(selection, lap.id, max))}>
                    Reference
                  </button>
                  <button type="button" className={toolClass} aria-label={`Take ${name} out`} onClick={() => apply(toggleLap(selection, lap.id, max))}>
                    <svg viewBox="0 0 10 10" aria-hidden="true" className="size-2.5 fill-none stroke-current stroke-[1.6]">
                      <path d="M1 1l8 8M9 1l-8 8" />
                    </svg>
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {isFull ? (
        <p role="alert" className="px-edge pb-2 leading-snug text-ink">
          You can compare {max} laps at once. Take one out first.
        </p>
      ) : null}

      {trackId ? (
        <>
          <Choices label="Which laps to list" className="items-center border-t border-panel-line pt-2.5">
            <Choice name="Valid only" isOn={isValidOnly} onClick={() => setValidOnly(!isValidOnly)} />
            {compareOthers ? <Choice name="Public laps" isOn={isPublicToo} onClick={() => setPublicToo(!isPublicToo)} /> : null}
            {track?.cars.length ? (
              <Select label="Car" hideLabel compact value={car} options={[{ value: "", label: "All cars" }, ...track.cars.map((c) => ({ value: c, label: carName(c) }))]} onChange={setCar} />
            ) : null}
          </Choices>
          {compareOthers ? null : (
            <PanelNote>
              Compare any {max} of your own laps. Pro compares up to {PLAN_FEATURES.PRO.maxOverlayLaps}, including other drivers’ laps.{" "}
              <Link href="/pricing" className={linkClass}>
                See the plans
              </Link>
            </PanelNote>
          )}
          {refusal ? (
            <p role="alert" className="px-edge pb-2 leading-snug text-lost">
              {refusal}
            </p>
          ) : null}
          {laps.error ? (
            <>
              <PanelNote>Your laps didn’t load.</PanelNote>
              <div className="px-edge pb-3">
                <button type="button" className={buttonClass} onClick={laps.reload}>
                  Try again
                </button>
              </div>
            </>
          ) : !items ? (
            <PanelNote>Loading laps…</PanelNote>
          ) : items.length === 0 ? (
            <PanelNote>No laps match these filters.</PanelNote>
          ) : (
            <DataTable
              columns={columns}
              rows={items}
              rowKey={(l) => l.lapId}
              isPicked={(l) => lapIds.includes(l.lapId)}
              onPick={(l) => {
                if (l.hasTelemetry) apply(toggleLap(selection, l.lapId, max));
              }}
              pickLabel={(l) => (l.hasTelemetry ? `Compare lap ${l.lapNumber}, ${lapTime(l.lapTimeMs) ?? "no time"}` : `Lap ${l.lapNumber} has no traces yet`)}
            />
          )}
        </>
      ) : (
        <PanelNote>Pick a track to see its laps.</PanelNote>
      )}
    </>
  );
}

function Swatch({ color }: { color: string | null }) {
  return <span aria-hidden="true" className="size-2.5 flex-none rounded-full" style={{ background: color ?? "transparent", boxShadow: color ? undefined : "inset 0 0 0 1px var(--color-panel-line)" }} />;
}
