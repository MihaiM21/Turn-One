import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { COMPANY } from "@/lib/site/company";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = pageMetadata("/company", COMPANY.meta);

/** Takes over from `/about`, which leads here once this page is on (next.config.ts). */
export default async function Page() {
  if (process.env.UI_V2_COMPANY !== "1") notFound();
  const { CompanyPage } = await import("@/components/site-v2/pages/company");
  return <CompanyPage />;
}
