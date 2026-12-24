import type { ModelMeta } from "./types";

export interface ModelMesh {
  /** x, y, z and group for each vertex. The group's low byte is the part, the high byte tells pieces of a part apart. */
  vertices: Int16Array;
  indices: Uint16Array;
}

/** Undoes `planes` in scripts/rig/pack.mjs: byte planes of zigzag differences back to values. */
function readPlanes(data: Uint8Array, offset: number, count: number, write: (i: number, value: number) => void) {
  let value = 0;
  for (let i = 0; i < count; i++) {
    const zigzag = data[offset + i] | (data[offset + count + i] << 8);
    value = (value + ((zigzag >> 1) ^ -(zigzag & 1))) & 0xffff;
    write(i, value);
  }
}

export function decodeModel(data: Uint8Array, { vertexCount, indexCount }: Pick<ModelMeta, "vertexCount" | "indexCount">): ModelMesh {
  const expected = vertexCount * 8 + indexCount * 2;
  if (data.length !== expected) throw new Error(`model file has ${data.length} bytes, expected ${expected}`);
  const vertices = new Int16Array(vertexCount * 4);
  for (let field = 0; field < 4; field++) readPlanes(data, field * 2 * vertexCount, vertexCount, (i, v) => (vertices[i * 4 + field] = v));
  const indices = new Uint16Array(indexCount);
  readPlanes(data, vertexCount * 8, indexCount, (i, v) => (indices[i] = v));
  return { vertices, indices };
}

/** Stored coordinates are fractions of this. */
export const UNIT = 32000;

export async function fetchModel(meta: ModelMeta, signal?: AbortSignal): Promise<ModelMesh> {
  const response = await fetch(meta.file, { signal });
  if (!response.ok || !response.body) throw new Error(`${meta.file}: HTTP ${response.status}`);
  const unpacked = response.body.pipeThrough(new DecompressionStream("gzip"));
  return decodeModel(new Uint8Array(await new Response(unpacked).arrayBuffer()), meta);
}
