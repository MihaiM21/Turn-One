import OldPage from "./old-page";

/** Turn One Link opens this address with `?code=`: it has to stay. */
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  if (process.env.UI_V2_COMPUTERS === "1") {
    const { ComputersDesk } = await import("@/components/computers/computers-desk");
    const { code } = await searchParams;
    return <ComputersDesk code={typeof code === "string" ? code : ""} />;
  }
  return <OldPage />;
}
