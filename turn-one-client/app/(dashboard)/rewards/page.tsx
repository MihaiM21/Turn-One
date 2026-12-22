import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_REWARDS === "1") {
    const { RewardsDesk } = await import("@/components/rewards/rewards-desk");
    return <RewardsDesk />;
  }
  return <OldPage />;
}
