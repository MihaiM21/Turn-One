import { DriverDesk } from "@/components/driver/driver-desk";

export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  return <DriverDesk username={decodeURIComponent((await params).username)} />;
}
