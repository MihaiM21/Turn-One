/**
 * Packs the meshes written by export.py for the browser.
 *
 *   node scripts/rig/pack.mjs DIR
 *
 * DIR holds car.v/.i/.json, pu.* and nk.*. Writes public/rig/<name>.<hash>.bin and lib/rig/models.gen.ts.
 *
 * A file is ten byte planes, gzipped: low and high bytes of x, y, z and group for every vertex, then of
 * every index. Each value is stored as the zigzag difference from the one before it, which is what makes
 * it compress. `lib/rig/codec.ts` reads it back.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const source = process.argv[2];
if (!source) throw new Error("usage: node scripts/rig/pack.mjs DIR");

/** Low and high bytes of zigzag deltas, one plane each. */
function planes(count, read) {
  const low = Buffer.alloc(count);
  const high = Buffer.alloc(count);
  let previous = 0;
  for (let i = 0; i < count; i++) {
    const value = read(i);
    const delta = (value - previous) & 0xffff;
    const zigzag = ((delta << 1) ^ (delta & 0x8000 ? 0xffff : 0)) & 0xffff;
    low[i] = zigzag & 0xff;
    high[i] = zigzag >> 8;
    previous = value;
  }
  return [low, high];
}

const out = join(root, "public/rig");
mkdirSync(out, { recursive: true });
for (const file of readdirSync(out)) if (file.endsWith(".bin")) rmSync(join(out, file));

const models = {};
for (const name of ["car", "pu", "nk"]) {
  const v = readFileSync(join(source, `${name}.v`));
  const i = readFileSync(join(source, `${name}.i`));
  const meta = JSON.parse(readFileSync(join(source, `${name}.json`), "utf8"));
  const vertexCount = v.length / 8;
  const indexCount = i.length / 4;
  if (vertexCount > 65536) throw new Error(`${name}: ${vertexCount} vertices don't fit 16-bit indices`);

  const data = Buffer.concat([
    ...[0, 2, 4, 6].flatMap((offset) => planes(vertexCount, (k) => v.readUInt16LE(k * 8 + offset))),
    ...planes(indexCount, (k) => i.readUInt32LE(k * 4)),
  ]);
  const packed = gzipSync(data, { level: 9 });
  const hash = createHash("sha256").update(packed).digest("hex").slice(0, 8);
  writeFileSync(join(out, `${name}.${hash}.bin`), packed);

  // Where each part sits, so labels and layouts don't need the mesh.
  const sums = meta.parts.map(() => [0, 0, 0, 0]);
  for (let k = 0; k < vertexCount; k++) {
    const s = sums[v.readUInt16LE(k * 8 + 6) & 0xff];
    for (let axis = 0; axis < 3; axis++) s[axis] += (v.readInt16LE(k * 8 + axis * 2) / 32000) * meta.scale + meta.centre[axis];
    s[3]++;
  }
  const round = (x, digits = 4) => Number(x.toFixed(digits));
  models[name] = {
    file: `/rig/${name}.${hash}.bin`,
    bytes: packed.length,
    vertexCount,
    indexCount,
    scale: round(meta.scale, 6),
    centre: meta.centre.map((x) => round(x, 6)),
    parts: meta.parts.map((p, k) => ({ ...p, at: sums[k].slice(0, 3).map((x) => round(x / sums[k][3])) })),
  };
  console.log(name, meta.parts.length, "parts", vertexCount, "vertices", indexCount / 3, "triangles", (packed.length / 1024).toFixed(0), "KB");
}

/** One line per part, so a changed part is a one-line diff. */
const model = ([name, { parts, ...meta }]) =>
  `  ${name}: {\n${Object.entries(meta).map(([k, v]) => `    ${k}: ${JSON.stringify(v)},\n`).join("")}    parts: [\n${parts.map((p) => `      ${JSON.stringify(p)},\n`).join("")}    ],\n  },\n`;

writeFileSync(
  join(root, "lib/rig/models.gen.ts"),
  `// Written by scripts/rig/pack.mjs. Don't edit.\nimport type { ModelMeta, ModelName } from "./types";\n\nexport const MODELS: Record<ModelName, ModelMeta> = {\n${Object.entries(models).map(model).join("")}};\n`,
);
