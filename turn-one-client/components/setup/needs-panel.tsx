import { PRIVACY_POINTS, REQUIREMENTS } from "@/components/turn-one-link/setup-content";
import { Panel } from "@/components/workbench/panel";
import { SETUP_PANELS } from "@/lib/workbench/levels";

export function NeedsPanel() {
  return (
    <Panel title={SETUP_PANELS.needs} className="flex-1">
      <dl>
        {REQUIREMENTS.map((need) => (
          <div key={need.label} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 border-t border-panel-line px-edge py-2 first:border-t-0 first:pt-0.5">
            <dt className="text-ink-dim">{need.label}</dt>
            <dd className="text-pretty leading-snug">{need.value}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-panel-line px-edge pb-1 pt-3 font-semibold">What Turn One Link never does</p>
      <ul className="list-disc space-y-1 pb-3 pl-7 pr-edge leading-snug text-ink-mid">
        {PRIVACY_POINTS.doesNot.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </Panel>
  );
}
