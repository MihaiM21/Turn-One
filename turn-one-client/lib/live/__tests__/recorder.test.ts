import { describe, expect, it } from "vitest";

import { valueAt } from "@/lib/lap/lap";
import { LAP } from "@/lib/lap/sample";
import { ghostAt, readTick, type Measure, type Reference } from "@/lib/live/follow";
import { createRecorder } from "@/lib/live/recorder";
import { createLiveStore } from "@/lib/live/store";

const seconds = LAP.time[LAP.n - 1];
const SAMPLE = { view: LAP } as Reference;

/** Drives the sample lap in front of a recorder, the way an overlay does. */
function overlay() {
  globalThis.requestAnimationFrame ??= () => 0;
  let clock = 0;
  const store = createLiveStore<Measure>(() => clock);
  const recorder = createRecorder();
  return {
    store,
    recorder,
    drive(lap: number, { slower = 1, from = 0, to = 1 } = {}) {
      for (let t = from * seconds * slower; t < seconds * slower * to; t += 0.05) {
        clock += 0.05;
        const at = ghostAt(SAMPLE, t / slower);
        store.take({ ...readTick({ lap, speed: valueAt(LAP, LAP.speed, at) / slower })!, timeS: t, distanceM: at });
        recorder.take(store.get());
      }
    },
  };
}

describe("the best lap of what went by", () => {
  it("measures the next lap against it", () => {
    const { store, recorder, drive } = overlay();
    drive(1);
    expect(store.get().gapS).toBeNull();
    drive(2, { slower: 1.02, to: 0.02 });
    const best = recorder.done(1, seconds * 1000, true);
    expect(best?.view.lengthM).toBeGreaterThan(LAP.lengthM - 20);
    store.measureAgainst(best);
    drive(2, { slower: 1.02, from: 0.02, to: 0.5 });
    expect(store.get().gapS).toBeCloseTo(seconds * 0.5 * 0.02, 0);
  });

  it("isn't one that was cut, slower, or only half seen", () => {
    const { recorder, drive } = overlay();
    drive(1, { from: 0.3 });
    drive(2);
    drive(3);
    drive(4, { slower: 1.01 });
    drive(5, { to: 0.1 });
    expect(recorder.done(1, seconds * 1000, true)).toBeNull();
    expect(recorder.done(2, seconds * 1000, false)).toBeNull();
    expect(recorder.done(3, seconds * 1000, true)?.timeMs).toBe(seconds * 1000);
    expect(recorder.done(4, seconds * 1010, true)).toBeNull();
    expect(recorder.done(9, 1000, true)).toBeNull();
  });

  it("is gone on another track", () => {
    const { recorder, drive } = overlay();
    drive(1);
    drive(2, { to: 0.1 });
    recorder.forget();
    expect(recorder.done(1, seconds * 1000, true)).toBeNull();
  });
});
