import Link from "next/link";

import { LegalDisclaimer } from "@/components/footer/legal-disclaimer";
import { Scene } from "@/components/rig/scene";
import { SceneList } from "@/components/rig/scene-list";
import { Plain, Ending } from "@/components/site-v2/page-parts";
import { Display, Lead, Rows } from "@/components/site-v2/ui";
import { COMPANY, COMPANY_TALK, COMPANY_WORK } from "@/lib/site/company";
import { MAKE } from "@/lib/site/shared";

export function CompanyPage() {
  return (
    <main>
      <Scene first show="engine">
        <Display as="h1" size="hero" className="stage:text-[clamp(3.4rem,6.9vw,7rem)]">
          {COMPANY.title}
        </Display>
        <Lead className="mt-4 stage:mt-5">{COMPANY.text}</Lead>
      </Scene>
      <Scene show={MAKE.items[0].scene}>
        <Display>{MAKE.title}</Display>
        <SceneList items={MAKE.items} />
      </Scene>
      <Plain>
        <Display size="section">{COMPANY_WORK.title}</Display>
        <Rows className="mt-7" rows={COMPANY_WORK.rows} />
        <LegalDisclaimer className="mt-6 max-w-[90ch] text-sm text-[#a0a0a0]" />
        <Display size="section" className="mt-20 stage:mt-24">
          {COMPANY_TALK.title}
        </Display>
        <Rows
          className="mt-7"
          rows={COMPANY_TALK.rows.map((row) => ({
            ...row,
            note: (
              <Link href="/contact" className="text-bone underline underline-offset-4 hover:text-white" aria-label={`${COMPANY_TALK.action}: ${row.name}`}>
                {COMPANY_TALK.action}
              </Link>
            ),
          }))}
        />
      </Plain>
      <Ending />
    </main>
  );
}
