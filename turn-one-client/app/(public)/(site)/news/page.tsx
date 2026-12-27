import type { Metadata } from "next";

import { DeadEnd } from "@/components/site-v2/dead-end";
import { NewsPage } from "@/components/site-v2/pages/news";
import { GoLink } from "@/components/site-v2/ui";
import { getLatestSession } from "@/lib/f1/latest";
import { generateSEO } from "@/lib/seo";
import { NEWS } from "@/lib/site/news";
import { socialImage } from "@/lib/site/social";

// The session is kept in memory and read again behind the page (lib/f1/latest.ts), so this is quick. Built ahead
// of time it would be a page without a session: the build has no F1 data.
export const dynamic = "force-dynamic";

export const metadata: Metadata = generateSEO({ ...NEWS.meta, url: "/news", image: socialImage("/f1") });

export default async function Page() {
  const latest = await getLatestSession();
  if (latest) return <NewsPage latest={latest} />;
  return (
    <DeadEnd title={NEWS.loading.title} text={NEWS.loading.text}>
      <GoLink href="/f1">F1 Archive</GoLink>
    </DeadEnd>
  );
}
