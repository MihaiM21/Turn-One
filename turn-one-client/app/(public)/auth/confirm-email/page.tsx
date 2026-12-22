import OldPage from "./old-page";

export default async function Page(props: PageProps<"/auth/confirm-email">) {
  if (process.env.UI_V2_AUTH === "1") {
    const { token } = await props.searchParams;
    const { ConfirmEmail } = await import("@/components/site-v2/auth/confirm-email");
    return <ConfirmEmail token={typeof token === "string" ? token : ""} />;
  }
  return <OldPage {...props} />;
}
