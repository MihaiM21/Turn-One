import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LEVEL } from "@/lib/site/auth";
import { authMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = authMetadata("/auth/level", LEVEL.meta);

/** Asked once, after the first sign-in (lib/join.ts). */
export default async function Page({ searchParams }: PageProps<"/auth/level">) {
  if (process.env.UI_V2_AUTH !== "1") notFound();
  const { next } = await searchParams;
  const { LevelPage } = await import("@/components/site-v2/pages/level");
  return <LevelPage next={typeof next === "string" ? next : "/dashboard"} />;
}
