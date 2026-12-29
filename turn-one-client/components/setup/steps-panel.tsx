import Link from "next/link";

import { SETUP_STEPS, TROUBLESHOOTING } from "@/components/turn-one-link/setup-content";
import { Panel, toolClass } from "@/components/workbench/panel";
import { SETUP_PANELS } from "@/lib/workbench/levels";

import { Fold } from "./fold";

export function StepsPanel() {
  return (
    <Panel
      title={SETUP_PANELS.steps}
      className="flex-1"
      tools={
        <Link href="/download" className={toolClass}>
          Full guide
        </Link>
      }
    >
      <ol>
        {SETUP_STEPS.map((step, i) => (
          <li key={step.title} className="grid grid-cols-[28px_minmax(0,1fr)] border-t border-panel-line px-edge py-2.5 first:border-t-0 first:pt-0.5">
            <span className="font-figures font-semibold text-ink-dim">{i + 1}</span>
            <div>
              <p className="font-semibold">{step.title}</p>
              <p className="mt-0.5 max-w-[62ch] text-pretty leading-snug text-ink-mid">{step.description}</p>
            </div>
          </li>
        ))}
      </ol>
      <p id="help" className="border-t border-panel-line px-edge pb-1 pt-3 font-semibold">
        If something goes wrong
      </p>
      {TROUBLESHOOTING.map((item) => (
        <Fold key={item.question} group="help" title={item.question}>
          <p className="max-w-[62ch] text-pretty">{item.answer}</p>
        </Fold>
      ))}
    </Panel>
  );
}
