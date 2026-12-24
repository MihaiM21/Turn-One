import type { Metadata } from "next";

import { PricingPage } from "@/components/site-v2/pages/pricing";
import { PRICING } from "@/lib/site/pricing";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = pageMetadata("/pricing", PRICING.meta);

export default function Page() {
  return <PricingPage />;
}
