/**
 * The 3D instrument: our own car and power unit drawn live as line art over a halftone.
 *
 * Coordinates are the car's: metres, +X forward, +Y left, Z up, front axle at x = 0.
 */
export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** `car` is the 2026 car, `pu` the PU26 power unit, `nk` the gearbox, cooling, intake and tailpipe around it. */
export type ModelName = "car" | "pu" | "nk";

export interface PartMeta {
  name: string;
  /** What it is bolted to; these move together. */
  assembly: string;
  /** Direction this part leaves its assembly in, stored in the model. */
  explode: Vec3;
  /** Direction the whole assembly leaves in. */
  assemblyExplode: Vec3;
  /** When it leaves, 0 first. */
  order: number;
  /** Its centre. */
  at: Vec3;
}

export interface ModelMeta {
  file: string;
  bytes: number;
  vertexCount: number;
  indexCount: number;
  scale: number;
  centre: Vec3;
  parts: PartMeta[];
}

export interface Part extends PartMeta {
  model: ModelName;
  /** Position in the list of every part of every model; the shaders look parts up by it. */
  index: number;
}
