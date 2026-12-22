import { DashboardHub } from "@/components/dashboard/hub/dashboard-hub";

export default async function DashboardPage() {
  if (process.env.UI_V2_APP_HOME === "1") {
    const { HomeDesk } = await import("@/components/app-home/home-desk");
    return <HomeDesk />;
  }
  return <DashboardHub />;
}
