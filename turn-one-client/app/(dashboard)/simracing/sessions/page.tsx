import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_LAPS === "1") {
    const { LapsDesk } = await import("@/components/sessions/laps-desk");
    return <LapsDesk />;
  }
  return <OldPage />;
}
