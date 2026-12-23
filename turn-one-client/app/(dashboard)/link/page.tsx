import { ComputersDesk } from "@/components/computers/computers-desk";

/** Turn One Link opens this address with `?code=`: it has to stay. */
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  return <ComputersDesk code={typeof code === "string" ? code : ""} />;
}
