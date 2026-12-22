import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_LIVE === "1") {
    const { LiveDesk } = await import("@/components/live/live-desk");
    return <LiveDesk />;
  }
  return <OldPage />;
}
