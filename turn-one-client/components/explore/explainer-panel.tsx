import { EXPLORE } from "@/lib/site/explore"
import type { PlotExplainer } from "@/lib/plots/types"

/**
 * How to read the chart beside it. Rival tools put this on a separate FAQ page,
 * which is no use at the moment someone is staring at a chart, so it stays open
 * next to the thing being explained.
 */
export function ExplainerPanel({ explainer }: { explainer: PlotExplainer }) {
  return (
    <aside className="space-y-4 border-t border-[#2e2e2e] pt-5 text-[#cfcfcf]">
      <h2 className="font-display text-3xl leading-none tracking-normal text-bone">{EXPLORE.howToRead}</h2>
      <p className="text-bone">{explainer.whatItShows}</p>
      <ul className="list-disc space-y-2 pl-5 marker:text-[#8f8f8f]">
        {explainer.howToRead.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {explainer.whatToLookFor && <p className="border-t border-[#2e2e2e] pt-4">{explainer.whatToLookFor}</p>}
      {explainer.glossary && explainer.glossary.length > 0 && (
        <dl className="space-y-3 border-t border-[#2e2e2e] pt-4 text-base">
          {explainer.glossary.map((entry) => (
            <div key={entry.term}>
              <dt className="font-semibold text-bone">{entry.term}</dt>
              <dd className="text-[#a59f94]">{entry.definition}</dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  )
}
