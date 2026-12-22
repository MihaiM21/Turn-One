import OldPage from "./old-page";

export default async function Page(props: { searchParams: Promise<{ token?: string | string[] }> }) {
  if (process.env.UI_V2_AUTH === "1") {
    const { token } = await props.searchParams;
    const { AuthScene } = await import("@/components/site-v2/auth/auth-scene");
    const { ResetForm } = await import("@/components/site-v2/auth/passwords");
    const { RESET } = await import("@/lib/site/auth");
    return (
      <AuthScene show="bare" title={RESET.title}>
        <ResetForm token={typeof token === "string" ? token : ""} />
      </AuthScene>
    );
  }
  return <OldPage {...props} />;
}
