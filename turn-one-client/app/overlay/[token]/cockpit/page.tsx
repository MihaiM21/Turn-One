import { Overlay } from "@/components/overlays/overlay";

/** Pasted into OBS: the address has to stay. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Overlay id="cockpit" token={(await params).token} />;
}
