import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_OVERLAYS === "1") {
    const { OverlaysDesk } = await import("@/components/overlays/overlays-desk");
    return <OverlaysDesk />;
  }
  return <OldPage />;
}
