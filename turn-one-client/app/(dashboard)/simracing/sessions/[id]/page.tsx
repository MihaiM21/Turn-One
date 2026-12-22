import OldPage from "./old-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (process.env.UI_V2_LAP === "1") {
    const { id } = await params;
    const { SessionLap } = await import("@/components/lap/session/session-lap");
    return <SessionLap id={id} />;
  }
  return <OldPage />;
}
