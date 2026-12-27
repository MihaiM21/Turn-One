import { buttonClass } from "@/components/workbench/button";
import { PanelNote } from "@/components/workbench/panel";
import { imagesLine } from "@/lib/generator/export";
import { PLOT_BY_KEY } from "@/lib/plots/catalog";

interface QueueProps {
  keys: string[];
  sizes: number;
  isExporting: boolean;
  onRemove: (key: string) => void;
  onClear: () => void;
  onExport: () => void;
}

/** Charts to be exported together. */
export function Queue({ keys, sizes, isExporting, onRemove, onClear, onExport }: QueueProps) {
  return (
    <section aria-label="Queue" className="border-t border-panel-line pb-2.5">
      <h4 className="px-edge py-2.5 font-semibold">Queue</h4>
      {keys.length ? (
        <>
          <ul>
            {keys.map((key) => {
              const title = PLOT_BY_KEY.get(key)?.shortTitle ?? key;
              return (
                <li key={key} className="flex items-center justify-between gap-2 border-t border-panel-line px-edge py-1">
                  {title}
                  <button type="button" aria-label={`Take ${title} out of the queue`} onClick={() => onRemove(key)} className={buttonClass}>
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-panel-line px-edge pt-2 text-ink-mid">{imagesLine(keys.length, sizes)}</p>
          <div className="flex flex-wrap gap-1.5 px-edge pt-2">
            <button type="button" disabled={isExporting || !sizes} onClick={onExport} className={buttonClass}>
              Export the queue
            </button>
            <button type="button" onClick={onClear} className={buttonClass}>
              Clear
            </button>
          </div>
        </>
      ) : (
        <PanelNote>Empty. Add charts to export them together.</PanelNote>
      )}
    </section>
  );
}
