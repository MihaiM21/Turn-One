"use client";

import { useState } from "react";

import { AdminsOnly } from "@/components/admin/admins-only";
import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { useAddress } from "@/lib/admin/address";
import { getWaiting, racesWith, type Settled } from "@/lib/admin/predictions";
import { ADMIN_PREDICTIONS_LAYOUTS, ADMIN_PREDICTIONS_PANELS, type AdminPredictionsPanelId } from "@/lib/workbench/levels";

import { RacesPanel } from "./races-panel";
import { ResultsPanel } from "./results-panel";

const IDS = Object.keys(ADMIN_PREDICTIONS_PANELS) as AdminPredictionsPanelId[];

export function AdminPredictionsDesk() {
  return (
    <AdminsOnly title={ADMIN_PREDICTIONS_PANELS.races}>
      <Predictions />
    </AdminsOnly>
  );
}

function Predictions() {
  const [search, write] = useAddress();
  const picked = search.get("race");
  const waiting = useAnswer("waiting", getWaiting);
  // Kept here: the race leaves the waiting list once it is settled, and its outcome should stay.
  const [settled, setSettled] = useState<{ race: string; outcome: Settled } | null>(null);
  const races = waiting.data && racesWith(waiting.data);

  const panel = (id: AdminPredictionsPanelId) => {
    if (id === "races") return { node: <RacesPanel races={races} waiting={waiting} isAll={search.get("show") === "all"} picked={picked} write={write} /> };
    return {
      node: (
        <ResultsPanel
          key={picked ?? "none"}
          id={picked}
          race={races?.find((r) => r.id === picked)}
          isListed={!!races}
          settled={settled?.race === picked ? settled.outcome : null}
          onSettled={(race, outcome) => {
            setSettled({ race, outcome });
            waiting.reload();
          }}
        />
      ),
    };
  };
  return <Desk page="admin-predictions" ids={IDS} names={ADMIN_PREDICTIONS_PANELS} layouts={ADMIN_PREDICTIONS_LAYOUTS} panel={panel} />;
}
