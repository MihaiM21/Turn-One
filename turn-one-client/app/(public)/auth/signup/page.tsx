import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_AUTH === "1") {
    const { AuthScene } = await import("@/components/site-v2/auth/auth-scene");
    const { JoinForm } = await import("@/components/site-v2/auth/join");
    const { JOIN_PAGE } = await import("@/lib/site/auth");
    return (
      <AuthScene show="hands" title={JOIN_PAGE.title}>
        <JoinForm />
      </AuthScene>
    );
  }
  return <OldPage />;
}
