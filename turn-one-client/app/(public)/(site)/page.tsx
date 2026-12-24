import type { Metadata } from "next";
import { HomePage } from "@/components/home/home-page";
import { generateSEO } from "@/lib/seo";
import { socialImage } from "@/lib/site/social";

// The leaderboard is read on the server; again every 5 minutes.
export const revalidate = 300;

export const metadata: Metadata = generateSEO({
  title: "Sim Racing Telemetry for ACC, F1 25 and iRacing",
  description:
    "Find the tenth in every corner. Turn One Link records every lap in ACC, EA SPORTS F1 25 and iRacing; the web shows where you lose time, corner by corner, against your best and verified leaderboards.",
  url: "/",
  image: socialImage("/"),
  keywords: [
    "sim racing telemetry",
    "ACC telemetry",
    "F1 25 telemetry",
    "iRacing telemetry",
    "lap analysis",
    "sim racing leaderboards",
  ],
});

export default function RootPage() {
  return <HomePage />;
}
