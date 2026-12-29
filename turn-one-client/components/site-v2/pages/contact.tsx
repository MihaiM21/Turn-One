import { Scene } from "@/components/rig/scene";
import { ContactForm } from "@/components/site-v2/contact-form";
import { Plain } from "@/components/site-v2/page-parts";
import { Display, Lead } from "@/components/site-v2/ui";
import { ObfuscatedEmail } from "@/components/ui/obfuscated-email";
import { CONTACT } from "@/lib/site/company";

export function ContactPage() {
  return (
    <main>
      <Scene first show="plan">
        <Display as="h1" size="hero">
          {CONTACT.title}
        </Display>
        <Lead className="mt-4 stage:mt-5">{CONTACT.text}</Lead>
        <p className="mt-4 min-h-7 text-xl">
          <ObfuscatedEmail user="contact" domain="t1f1.com" asLink className="text-bone underline underline-offset-4 hover:text-white" />
        </p>
      </Scene>
      <Plain>
        <h2 className="sr-only">Message</h2>
        <ContactForm />
      </Plain>
    </main>
  );
}
