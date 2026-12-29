import { Scene } from "@/components/rig/scene";
import { Chapters, Ending, Plain } from "@/components/site-v2/page-parts";
import { Display, GoLink, Lead } from "@/components/site-v2/ui";
import { BETA_SIGNUP_HREF } from "@/lib/navigation/site-nav";
import { PRODUCT, PRODUCT_CHAPTERS } from "@/lib/site/product";
import { JOIN } from "@/lib/site/shared";

export function ProductPage() {
  return (
    <main>
      <Scene first show="wall">
        <Display as="h1" size="hero">
          {PRODUCT.title}
        </Display>
        <Lead className="mt-4 stage:mt-5">{PRODUCT.text}</Lead>
        <div className="mt-5 flex flex-wrap gap-2.5 stage:mt-7">
          <GoLink href={BETA_SIGNUP_HREF}>{JOIN}</GoLink>
          <GoLink tone="quiet" href="/#tool">
            {PRODUCT.tryIt}
          </GoLink>
        </div>
      </Scene>
      <Plain>
        <Chapters chapters={PRODUCT_CHAPTERS} />
      </Plain>
      <Ending />
    </main>
  );
}
