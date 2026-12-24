"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { linkClass } from "@/components/workbench/button";
import { getLaps, SimApiError } from "@/lib/simracing/api";
import { compareQuery } from "@/lib/simracing/lap-choice";

/** Old comparison links. A session compares any two of its laps in place, so this opens it that way. */
export default function CompareSessionRedirect() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [hasFailed, setFailed] = useState(false);

  useEffect(() => {
    let isGone = false;
    getLaps(id).then(
      (laps) => {
        if (!isGone) router.replace(`/simracing/sessions/${id}?${compareQuery(laps)}`);
      },
      (error: unknown) => {
        if (isGone) return;
        if (!(error instanceof SimApiError)) console.error(error);
        setFailed(true);
      },
    );
    return () => {
      isGone = true;
    };
  }, [id, router]);

  return hasFailed ? (
    <p role="alert" className="p-3 text-ink-mid">
      This session didn’t load.{" "}
      <Link href="/simracing/sessions" className={linkClass}>
        Open it from your sessions
      </Link>
    </p>
  ) : (
    <p className="p-3 text-ink-mid">Loading the session…</p>
  );
}
