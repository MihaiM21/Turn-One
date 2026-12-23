import type { Metadata } from "next";

import { LevelPage } from "@/components/site-v2/pages/level";
import { LEVEL } from "@/lib/site/auth";
import { authMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = authMetadata("/auth/level", LEVEL.meta);

/** Asked once, after the first sign-in (lib/join.ts). */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <LevelPage next={typeof next === "string" ? next : "/dashboard"} />;
}
