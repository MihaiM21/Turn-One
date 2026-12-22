import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_AUTH === "1") {
    const { AuthScene } = await import("@/components/site-v2/auth/auth-scene");
    const { SMALL } = await import("@/components/site-v2/ui");
    const { CHECK_EMAIL } = await import("@/lib/site/auth");
    return (
      <AuthScene show="profile" title={CHECK_EMAIL.title} text={CHECK_EMAIL.text}>
        <p className={SMALL}>{CHECK_EMAIL.help}</p>
      </AuthScene>
    );
  }
  return <OldPage />;
}
