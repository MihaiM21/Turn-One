"use client";

import { AdminsOnly } from "@/components/admin/admins-only";
import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { useAddress } from "@/lib/admin/address";
import { carTargets, readSim, trackTargets } from "@/lib/admin/catalog";
import { getAllCars, getAllTracks, getCarClasses, getCatalogReview } from "@/lib/simracing/leaderboards";
import { ADMIN_CATALOG_LAYOUTS, ADMIN_CATALOG_PANELS, type AdminCatalogPanelId } from "@/lib/workbench/levels";

import { ReviewPanel } from "./review-panel";

const IDS = Object.keys(ADMIN_CATALOG_PANELS) as AdminCatalogPanelId[];

export function AdminCatalogDesk() {
  return (
    <AdminsOnly title={ADMIN_CATALOG_PANELS.tracks}>
      <Catalog />
    </AdminsOnly>
  );
}

function Catalog() {
  const [search, write] = useAddress();
  const sim = readSim(search.get("sim"));
  const review = useAnswer(`review ${sim}`, () => getCatalogReview(sim === "all" ? undefined : sim));
  const curated = useAnswer("curated", async () => {
    const [tracks, cars, classes] = await Promise.all([getAllTracks(), getAllCars(), getCarClasses()]);
    return { tracks: trackTargets(tracks), cars: carTargets(cars), classes };
  });
  const reload = () => {
    review.reload();
    curated.reload();
  };

  const panel = (id: AdminCatalogPanelId) => {
    const key = id === "tracks" ? "track" : "car";
    return {
      node: (
        <ReviewPanel
          kind={key}
          sim={sim}
          onSim={(next) => write({ sim: next === "iracing" ? null : next })}
          review={review}
          curated={curated}
          picked={search.get(key)}
          onPick={(entry) => write({ [key]: entry })}
          onChanged={reload}
        />
      ),
    };
  };
  return <Desk page="admin-catalog" ids={IDS} names={ADMIN_CATALOG_PANELS} layouts={ADMIN_CATALOG_LAYOUTS} panel={panel} />;
}
