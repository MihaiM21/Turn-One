import { WatchDesk } from "@/components/spectate/watch-desk";
import { generateSEO } from "@/lib/seo";

export const metadata = generateSEO({ title: "Watching", description: "A driver's car, live.", url: "/simracing/spectate", noIndex: true });

export default async function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return <WatchDesk key={sessionId} sessionId={sessionId} />;
}
