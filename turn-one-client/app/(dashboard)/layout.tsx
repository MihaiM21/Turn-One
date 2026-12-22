import { Suspense } from 'react';
import { Loading } from '@/components/ui/loading';
import { DashboardLayoutClient } from './dashboard-layout-client';
import { generateSEO } from '@/lib/seo';
import { Metadata } from 'next';


// Default metadata for dashboard - can be overridden by page-specific layouts
export const metadata: Metadata = generateSEO({
  title: 'Dashboard - Sim Racing Telemetry',
  description: 'Your Turn One dashboard: laps recorded by Turn One Link in ACC, EA SPORTS F1 25 and iRacing, corner-by-corner analysis, leaderboards and overlays.',
  url: '/dashboard',
  keywords: [
    'sim racing dashboard',
    'sim racing telemetry',
    'lap analysis',
    'sim racing leaderboards',
  ],
});

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // A build-time constant (next.config.ts): the frame that isn't used stays out of the bundle.
  if (process.env.UI_V2_SHELL === "1") {
    const { AppFrame } = await import('@/components/shell/app-frame');
    return (
      <Suspense fallback={<Loading />}>
        <AppFrame>{children}</AppFrame>
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<Loading />}>
      <DashboardLayoutClient>{children}</DashboardLayoutClient>
    </Suspense>
  );
}
