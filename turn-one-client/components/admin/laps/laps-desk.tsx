"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { Desk } from "@/components/workbench/desk";
import { filterQuery, getLaps, getLostUploads, getSummary, readFilters, type LapFilters } from "@/lib/admin/laps";
import { ADMIN_LAPS_LAYOUTS, ADMIN_LAPS_PANELS, type AdminLapsPanelId } from "@/lib/workbench/levels";

import { AdminsOnly } from "@/components/admin/admins-only";
import { LapPanel } from "./lap-panel";
import { LapsPanel } from "./laps-panel";
import { UploadsPanel } from "./uploads-panel";
import { useAnswer } from "@/hooks/use-answer";
import { useRepair } from "./use-repair";

const IDS = Object.keys(ADMIN_LAPS_PANELS) as AdminLapsPanelId[];

/** Every lap of every driver: what is wrong with them, and putting it right. */
export function AdminLapsDesk() {
  return (
    <AdminsOnly title={ADMIN_LAPS_PANELS.laps}>
      <Laps />
    </AdminsOnly>
  );
}

/** The filters, the page and the picked lap live in the address, so a link brings them back. */
function Laps() {
  const pathname = usePathname();
  const search = useSearchParams();
  const filters = readFilters(search);
  const picked = search.get("lap");

  const write = (next: LapFilters, lap: string | null) => {
    const query = filterQuery(next, lap);
    window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
  };
  // Read from the address itself: a search is written a moment after it was typed.
  const now = () => new URLSearchParams(window.location.search);
  const filter = (change: Partial<LapFilters>) => write({ ...readFilters(now()), page: 1, ...change }, now().get("lap"));
  const pick = (lap: string | null) => write(readFilters(now()), lap);

  const list = useAnswer(filterQuery(filters) || "all", () => getLaps(filters));
  const summary = useAnswer("summary", getSummary);
  const uploads = useAnswer("uploads", getLostUploads);
  const reload = () => {
    list.reload();
    summary.reload();
  };
  const repair = useRepair(reload);
  // While raw data can't be reached, ask again now and then, so the warning goes once it can.
  const isRawGone = summary.data?.rawData.isReachable === false;
  const { kept: counted, reload: recount } = summary;
  useEffect(() => {
    if (!isRawGone) return;
    const timer = setTimeout(recount, 15_000);
    return () => clearTimeout(timer);
  }, [isRawGone, counted, recount]);

  const panel = (id: AdminLapsPanelId) => {
    if (id === "laps") {
      return { node: <LapsPanel filters={filters} onFilter={filter} list={list} summary={summary} picked={picked} onPick={pick} repair={repair} />, stacked: undefined };
    }
    if (id === "lap") {
      const listed = list.data?.items.find((l) => l.id === picked);
      return {
        node: (
          <LapPanel
            key={picked ?? "none"}
            id={picked}
            listed={listed}
            repair={repair}
            isListed={!!list.data && !!summary.data}
            isRawReachable={summary.data?.rawData.isReachable}
            onChanged={reload}
            onDeleted={() => {
              pick(null);
              reload();
            }}
          />
        ),
      };
    }
    return { node: <UploadsPanel uploads={uploads} /> };
  };
  return <Desk page="admin-laps" ids={IDS} names={ADMIN_LAPS_PANELS} layouts={ADMIN_LAPS_LAYOUTS} panel={panel} />;
}
