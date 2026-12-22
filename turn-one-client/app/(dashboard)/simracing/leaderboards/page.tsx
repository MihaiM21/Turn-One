import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_LEADERBOARDS === "1") {
    const { BoardsDesk } = await import("@/components/boards/boards-desk");
    return <BoardsDesk />;
  }
  return <OldPage />;
}
