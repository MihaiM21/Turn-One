import { SimpleExplorer } from "@/components/explore/simple-explorer";
import { Display, Lead } from "@/components/site-v2/ui";
import { EXPLORE } from "@/lib/site/explore";

export function ExplorePage() {
  return (
    <main className="gutter bg-background pb-24 pt-[calc(72px+2.5rem)]">
      <Display as="h1" size="section">
        {EXPLORE.title}
      </Display>
      <Lead className="mt-4">{EXPLORE.text}</Lead>
      <SimpleExplorer />
    </main>
  );
}
