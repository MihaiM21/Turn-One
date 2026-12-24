"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { MaintenanceScreen } from "@/components/dashboard/maintenance-screen";
import { linkClass } from "@/components/workbench/button";
import { usePageMaintenance } from "@/hooks/usePageMaintenance";

const TARGET = "/games?tab=my-predictions";

/** Predictions live on the Games page; this address still leads there. */
export function PredictionsRedirect() {
  const router = useRouter();
  const { isDisabled, message, loading } = usePageMaintenance("predictions");

  useEffect(() => {
    if (!loading && !isDisabled) router.replace(TARGET);
  }, [router, loading, isDisabled]);

  if (loading) return null;
  if (isDisabled) return <MaintenanceScreen slug="predictions" message={message} />;
  return (
    <p className="p-3 text-sm text-ink-mid">
      Taking you to{" "}
      <Link href={TARGET} className={linkClass}>
        your predictions
      </Link>
      …
    </p>
  );
}
