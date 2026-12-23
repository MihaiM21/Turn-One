import { Overlay } from "@/components/overlays/overlay";

/** Pasted into OBS: the address has to stay. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Overlay id="leaderboard" token={(await params).token} />;
}
