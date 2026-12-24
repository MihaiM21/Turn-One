import { SessionLap } from "@/components/lap/session/session-lap";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <SessionLap id={(await params).id} />;
}
