import OldPage from "./old-page";

export default async function Page() {
  if (process.env.UI_V2_AUTH === "1") {
    const { AuthScene } = await import("@/components/site-v2/auth/auth-scene");
    const { SignInForm } = await import("@/components/site-v2/auth/sign-in");
    const { SIGN_IN } = await import("@/lib/site/auth");
    return (
      <AuthScene show="chase" title={SIGN_IN.title}>
        <SignInForm />
      </AuthScene>
    );
  }
  return <OldPage />;
}
