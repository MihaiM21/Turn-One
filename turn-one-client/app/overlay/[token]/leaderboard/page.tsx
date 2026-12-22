import OldPage from "./old-page";

/** Pasted into OBS: the address has to stay. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  if (process.env.UI_V2_OVERLAYS === "1") {
    const { Overlay } = await import("@/components/overlays/overlay");
    return <Overlay id="leaderboard" token={(await params).token} />;
  }
  return <OldPage />;
}
