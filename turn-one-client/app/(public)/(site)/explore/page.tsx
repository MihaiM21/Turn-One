import { ExplorePage } from "@/components/site-v2/pages/explore"

// The shell is static; the explorer loads its data on the client through the
// cached proxy, so the headings and the introduction are served immediately.
export const revalidate = 3600

export default function Explore() {
  return <ExplorePage />
}
