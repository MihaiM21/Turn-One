import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { ANATOMY, assemblyOf } from "@/lib/rig/anatomy";
import { decodeModel } from "@/lib/rig/codec";
import { MODELS } from "@/lib/rig/models.gen";
import { displacement, MODEL_NAMES, partNamed, PARTS, pivotOf, PIVOTS } from "@/lib/rig/parts";
import { POSTERS } from "@/lib/rig/posters.gen";
import { isSceneName } from "@/lib/rig/timeline";
import { labelsOf, needsOf, VIEW_NAMES, viewNamed } from "@/lib/rig/views";

const file = (path: string) => join(process.cwd(), "public", path);
const mesh = (name: (typeof MODEL_NAMES)[number]) => decodeModel(new Uint8Array(gunzipSync(readFileSync(file(MODELS[name].file)))), MODELS[name]);

describe("model files", () => {
  it.each(MODEL_NAMES)("%s unpacks to what the list says", (name) => {
    const meta = MODELS[name];
    expect(statSync(file(meta.file)).size).toBe(meta.bytes);

    const { vertices, indices } = mesh(name);
    let highest = 0;
    for (const i of indices) highest = Math.max(highest, i);
    expect(highest).toBeLessThan(meta.vertexCount);

    // Every part has geometry, and its centre is where the list puts it.
    const sums = meta.parts.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < meta.vertexCount; i++) {
      const sum = sums[vertices[i * 4 + 3] & 0xff];
      for (let axis = 0; axis < 3; axis++) sum[axis] += (vertices[i * 4 + axis] / 32000) * meta.scale + meta.centre[axis];
      sum[3]++;
    }
    meta.parts.forEach((part, i) => {
      expect(sums[i][3], part.name).toBeGreaterThan(0);
      part.at.forEach((v, axis) => expect(sums[i][axis] / sums[i][3], part.name).toBeCloseTo(v, 3));
    });
  });

  it("stays within what a visitor should have to download", () => {
    const total = MODEL_NAMES.reduce((sum, name) => sum + MODELS[name].bytes, 0);
    expect(MODELS.car.bytes).toBeLessThan(600 * 1024);
    expect(total).toBeLessThan(1024 * 1024);
  });

  it("refuses a file of the wrong length", () => {
    expect(() => decodeModel(new Uint8Array(10), { vertexCount: 4, indexCount: 3 })).toThrow("expected 38");
  });
});

describe("parts", () => {
  it("have names of their own", () => {
    expect(new Set(PARTS.map((p) => p.name)).size).toBe(PARTS.length);
    expect(() => partNamed("DRS")).toThrow();
  });

  it("each belong to exactly one assembly of the exploded car", () => {
    for (const part of PARTS) {
      expect(ANATOMY.filter((a) => a.match.test(part.name)).map((a) => a.name), part.name).toHaveLength(1);
    }
  });

  it("are where their labels point", () => {
    ANATOMY.forEach((a, i) => expect(assemblyOf(partNamed(a.anchor)), a.name).toBe(i));
    for (const view of VIEW_NAMES) {
      for (const label of labelsOf(view)) {
        const part = partNamed(label.part);
        expect(viewNamed(view, false).solid(part), label.text).toBe(1);
        expect(needsOf(view), label.text).toContain(part.model);
      }
    }
  });

  it("stay put until the car is taken apart", () => {
    for (const part of PARTS) {
      for (const v of displacement(part, { plate: 0, powerUnit: 0, corner: 0 })) expect(v).toBeCloseTo(0, 10);
    }
  });

  it("move left and right by the same amount", () => {
    const apart = { plate: 1, powerUnit: 0, corner: 0 };
    const [left, right] = ["CORNER_FL_tyre", "CORNER_FR_tyre"].map((name) => displacement(partNamed(name), apart));
    expect(left[0]).toBeCloseTo(right[0]);
    expect(left[1]).toBeCloseTo(-right[1]);
    expect(left[1]).toBeGreaterThan(0);
  });

  it("turn about their own axles", () => {
    for (const name of ["CORNER_FL_tyre", "CORNER_FR_tyre", "CORNER_RL_tyre", "CORNER_RR_tyre", "COCKPIT_WHEEL_rim"]) {
      const part = partNamed(name);
      const pivot = PIVOTS[pivotOf(part)];
      expect(Math.hypot(part.at[0] - pivot[0], part.at[2] - pivot[2]), name).toBeLessThan(0.08);
    }
    expect(pivotOf(partNamed("BODY_nose"))).toBe(0);
  });

  it("show the steering wheel's display to the driver, who sits behind it", () => {
    const { eye, target } = viewNamed("hands", false);
    expect(eye[0]).toBeLessThan(target[0]);
    expect(partNamed("COCKPIT_WHEEL_display").at[0]).toBeLessThan(partNamed("COCKPIT_WHEEL_rim").at[0]);
  });
});

describe("pictures", () => {
  it("exist for every scene, both ways up", () => {
    for (const view of VIEW_NAMES) expect(POSTERS).toHaveProperty(view);
    for (const [scene, { wide, tall }] of Object.entries(POSTERS)) {
      expect(isSceneName(scene), scene).toBe(true);
      expect(existsSync(file(wide)), wide).toBe(true);
      expect(existsSync(file(tall)), tall).toBe(true);
    }
  });
});
