import DownloadPage from "./download-page";

export default async function Page() {
  if (process.env.UI_V2_LINK === "1") {
    const { LinkPage } = await import("@/components/site-v2/pages/link");
    return <LinkPage />;
  }
  return <DownloadPage />;
}
