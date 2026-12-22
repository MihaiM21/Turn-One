import ContactPage from "./contact-page";

export default async function Page() {
  if (process.env.UI_V2_COMPANY === "1") {
    const { ContactPage: NewContactPage } = await import("@/components/site-v2/pages/contact");
    return <NewContactPage />;
  }
  return <ContactPage />;
}
