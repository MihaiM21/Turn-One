import { StreamsDesk } from "@/components/spectate/streams-desk";
import { generateSEO } from "@/lib/seo";

export const metadata = generateSEO({ title: "Spectate", description: "Drivers who are on track now and let others watch.", url: "/simracing/spectate", noIndex: true });

export default function Page() {
  return <StreamsDesk />;
}
