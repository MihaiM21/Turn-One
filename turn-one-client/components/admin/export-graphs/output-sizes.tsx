import { Setting, Switch } from "@/components/workbench/setting";
import { OUTPUT_SIZE_ORDER, OUTPUT_SIZES } from "@/lib/export/output-sizes";
import type { OutputSizeKey } from "@/types/export-types";

/** The sizes a picture can be made in; each picked one is its own file. */
export function OutputSizes({ picked, onChange }: { picked: OutputSizeKey[]; onChange: (next: OutputSizeKey[]) => void }) {
  return (
    <section aria-label="Sizes" className="border-t border-panel-line pb-1">
      <h4 className="px-edge pt-2.5 font-semibold">Sizes</h4>
      {OUTPUT_SIZE_ORDER.map((key) => {
        const size = OUTPUT_SIZES[key];
        return (
          <Setting key={key} name={size.label} text={`${size.width}×${size.height}`}>
            <Switch label={size.label} isOn={picked.includes(key)} onChange={(isOn) => onChange(isOn ? [...picked, key] : picked.filter((k) => k !== key))} />
          </Setting>
        );
      })}
    </section>
  );
}
