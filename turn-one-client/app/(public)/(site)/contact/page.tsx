import type { Metadata } from "next";

import { ContactPage } from "@/components/site-v2/pages/contact";
import { CONTACT } from "@/lib/site/company";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = pageMetadata("/contact", CONTACT.meta);

export default function Page() {
  return <ContactPage />;
}
