import type { Metadata } from "next";

import { LinkPage } from "@/components/site-v2/pages/link";
import { LINK } from "@/lib/site/link";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = pageMetadata("/download", LINK.meta);

export default function Page() {
  return <LinkPage />;
}
