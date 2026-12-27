import { Scene } from "@/components/rig/scene";
import { JsonLd } from "@/components/seo/json-ld";
import { Ending, Plain, Questions } from "@/components/site-v2/page-parts";
import { Display, GoLink, Lead } from "@/components/site-v2/ui";
import { BETA_SIGNUP_HREF } from "@/lib/navigation/site-nav";
import { faqJsonLd } from "@/lib/site/json-ld";
import { PRICING, PRICING_PLANS, PRICING_QUESTIONS, PRICING_ROWS } from "@/lib/site/pricing";
import { JOIN } from "@/lib/site/shared";
import { cn } from "@/lib/utils";

export function PricingPage() {
  return (
    <main>
      <JsonLd data={faqJsonLd(PRICING_QUESTIONS)} />
      <Scene first show="price" text={PRICING_PLANS[0].price}>
        <Display as="h1" size="hero" className="stage:text-[clamp(3.4rem,7vw,7rem)]">
          {PRICING.title}
        </Display>
        <Lead className="mt-4 stage:mt-5">{PRICING.text}</Lead>
        <GoLink href={BETA_SIGNUP_HREF} className="mt-5 stage:mt-7">
          {JOIN}
        </GoLink>
      </Scene>
      <Plain>
        <h2 className="sr-only">What each plan has</h2>
        <PlanTable />
        <Display size="section" className="mt-20 stage:mt-24">
          Before you ask
        </Display>
        <Questions className="mt-7" items={PRICING_QUESTIONS} />
      </Plain>
      <Ending />
    </main>
  );
}

const line = "border-t border-bone/15 px-1 py-3 stage:px-2 stage:py-3.5";

function PlanTable() {
  return (
    <table className="w-full table-fixed border-collapse text-[15px] stage:text-[17px]">
      <colgroup>
        <col className="w-[37%]" />
        <col span={3} />
      </colgroup>
      <thead>
        <tr>
          <td />
          {PRICING_PLANS.map((plan) => (
            <th key={plan.name} scope="col" className="font-display px-0.5 pb-4 align-bottom text-xs leading-none tracking-normal text-bone stage:px-2 stage:text-2xl">
              {plan.name}
              <span className="mt-1.5 block text-[clamp(1.6rem,4.6vw,4.4rem)]">{plan.price}</span>
              <span className="block pt-1 font-sans text-[13px] font-medium normal-case text-bone-dim">a month</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {PRICING_ROWS.map((row) => (
          <tr key={row.name}>
            <th scope="row" className={cn(line, "pl-0 text-left font-semibold leading-snug stage:pl-0")}>
              {row.name}
            </th>
            {row.values.map((value, i) => (
              <td key={PRICING_PLANS[i].name} className={cn(line, "text-center tabular-nums")}>
                {typeof value === "string" ? value : <Has it={value} />}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Has = ({ it }: { it: boolean }) => (
  <>
    <span aria-hidden="true" className={cn("inline-block size-3 rounded-full", it ? "bg-white" : "ring-[1.5px] ring-inset ring-[#555]")} />
    <span className="sr-only">{it ? "Included" : "Not included"}</span>
  </>
);
