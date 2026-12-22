import { PLANS } from "@/lib/plans";

/** Questions and answers for search engines. Only for ones that are on the page as well. */
export const faqJsonLd = (items: { question: string; answer: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
});

export const softwareJsonLd = ({ url, image, description }: { url: string; image: string; description: string }) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Turn One",
  url,
  image: `${url}${image}`,
  applicationCategory: "SportsApplication",
  operatingSystem: "Windows 10, Windows 11 (Turn One Link); any browser (analysis)",
  description,
  offers: PLANS.map((plan) => ({
    "@type": "Offer",
    name: plan.name,
    price: plan.price,
    priceCurrency: "USD",
    url: `${url}/pricing`,
  })),
});
