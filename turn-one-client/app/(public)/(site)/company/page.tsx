import type { Metadata } from "next";

import { CompanyPage } from "@/components/site-v2/pages/company";
import { COMPANY } from "@/lib/site/company";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = pageMetadata("/company", COMPANY.meta);

export default function Page() {
  return <CompanyPage />;
}
