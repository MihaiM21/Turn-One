import OldPage from "./old-page";

export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  if (process.env.UI_V2_DRIVER === "1") {
    const { DriverDesk } = await import("@/components/driver/driver-desk");
    return <DriverDesk username={decodeURIComponent((await params).username)} />;
  }
  return <OldPage params={params} />;
}
