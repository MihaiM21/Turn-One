import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_AUTH === "1") {
    const { AuthScene } = await import("@/components/site-v2/auth/auth-scene");
    const { ForgotForm } = await import("@/components/site-v2/auth/passwords");
    const { FORGOT } = await import("@/lib/site/auth");
    return (
      <AuthScene show="bare" title={FORGOT.title} text={FORGOT.text}>
        <ForgotForm />
      </AuthScene>
    );
  }
  return <OldPage />;
}
