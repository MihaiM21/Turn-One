import { getDashboardMetadata } from '@/lib/dashboard-metadata';

export const metadata = getDashboardMetadata('rewards');

export default function RewardsRouteLayout({ children }: { children: React.ReactNode }) {
  // The new page fills the screen with panels.
  if (process.env.UI_V2_REWARDS === "1") return children;
  return <main className="container mx-auto space-y-8 px-4 py-8">{children}</main>;
}
