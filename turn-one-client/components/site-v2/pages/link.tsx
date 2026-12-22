import { Scene } from "@/components/rig/scene";
import { LinkDownload } from "@/components/site-v2/link-download";
import { Chapters, Ending, Phone, Plain, Questions } from "@/components/site-v2/page-parts";
import { Display, Lead, Rows } from "@/components/site-v2/ui";
import { LINK, LINK_CHAPTERS, LINK_QUESTIONS, LINK_SETUP, LINK_SIMS_NOTE } from "@/lib/site/link";
import { WORKS_WITH } from "@/lib/site/shared";

export function LinkPage() {
  return (
    <main>
      <Scene first show="hands">
        <Display as="h1" size="hero">
          {LINK.title}
        </Display>
        <Lead className="mt-4 stage:mt-5">{LINK.text}</Lead>
        <div className="mt-5 stage:mt-7">
          <LinkDownload />
        </div>
      </Scene>
      <Plain>
        <Display size="section">{LINK_SETUP.title}</Display>
        <Rows className="mt-7" rows={LINK_SETUP.rows} />
        <Display size="section" className="mt-20 stage:mt-24">
          {WORKS_WITH.title}
        </Display>
        <Rows className="mt-7" rows={WORKS_WITH.rows} />
        <p className="mt-5 max-w-[66ch] text-[#cfcfcf]">{LINK_SIMS_NOTE}</p>
      </Plain>
      <Phone />
      <Plain>
        <Chapters chapters={LINK_CHAPTERS} />
        <Display size="section" id="help" className="mt-20 scroll-mt-24 stage:mt-24">
          If something is off
        </Display>
        <Questions className="mt-7" items={LINK_QUESTIONS} />
      </Plain>
      <Ending />
    </main>
  );
}
