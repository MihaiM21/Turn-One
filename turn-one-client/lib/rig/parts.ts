import { MODELS } from "./models.gen";
import { clamp, smooth } from "./math";
import type { ModelName, Part, Vec3 } from "./types";

export const MODEL_NAMES: ModelName[] = ["car", "pu", "nk"];

/** Every part of every model, in the order the shaders number them. */
export const PARTS: Part[] = MODEL_NAMES.flatMap((model) => MODELS[model].parts.map((part) => ({ ...part, model }))).map((part, index) => ({
  ...part,
  index,
}));

export const FIRST_PART: Record<ModelName, number> = {
  car: 0,
  pu: MODELS.car.parts.length,
  nk: MODELS.car.parts.length + MODELS.pu.parts.length,
};

const byName = new Map(PARTS.map((p) => [p.name, p]));
export function partNamed(name: string): Part {
  const part = byName.get(name);
  if (!part) throw new Error(`no part called ${name}`);
  return part;
}

/** Where an assembly goes in the exploded car, and when it leaves (0 first). */
interface Move {
  by: Vec3;
  turn: number;
}

/**
 * The exploded car is laid out like a plate in a manual: bodywork above, the running car in the middle,
 * the floor below. Every assembly stays whole and moves along one axis. `side` mirrors left and right.
 */
const PLATE: { match: RegExp; move: (side: number) => Move }[] = [
  { match: /^NK_(GEARBOX|TAILPIPE)/, move: () => ({ by: [-1.5, 0, 0], turn: 3 }) },
  { match: /^NK_COOLING/, move: (side) => ({ by: [-0.72, side * 0.5, 0], turn: 3 }) },
  { match: /^(NK|PU)_/, move: () => ({ by: [-0.72, 0, 0], turn: 3 }) },
  { match: /engine_cover|sidepod|intake/, move: () => ({ by: [-0.5, 0, 1.3], turn: 0 }) },
  { match: /exhaust/, move: () => ({ by: [-1.5, 0, 0], turn: 3 }) },
  { match: /^BODY_nose/, move: () => ({ by: [0.62, 0, 0], turn: 1 }) },
  { match: /^WING_F/, move: () => ({ by: [1.35, 0, 0], turn: 1 }) },
  { match: /^WING_R|rearlight/, move: () => ({ by: [-1.95, 0, 0.1], turn: 1 }) },
  { match: /floor|plank/, move: () => ({ by: [-0.55, 0, -0.9], turn: 2 }) },
  { match: /^CORNER_F/, move: (side) => ({ by: [0, side * 0.8, 0], turn: 1 }) },
  { match: /^CORNER_R/, move: (side) => ({ by: [-1.5, side * 0.8, 0], turn: 1 }) },
  { match: /^SUSP_F/, move: (side) => ({ by: [0, side * 0.22, 0], turn: 2 }) },
  { match: /^SUSP_R/, move: (side) => ({ by: [-1.5, side * 0.22, 0], turn: 2 }) },
  { match: /^COCKPIT_WHEEL/, move: () => ({ by: [-0.05, 0, 0.55], turn: 3 }) },
];

const STAY: Move = { by: [0, 0, 0], turn: 0 };
export const plateMove = (part: Part): Move => PLATE.find((rule) => rule.match.test(part.name))?.move(Math.sign(part.at[1])) ?? STAY;

const moves = PARTS.map(plateMove);

/** How far the models are taken apart, each 0 to 1. */
export interface Apart {
  /** The whole car, laid out as a plate. */
  plate: number;
  /** The power unit and what is around it. */
  powerUnit: number;
  /** The front right corner: wheel cover, tyre, disc. */
  corner: number;
}

/** Offset of a part from where it is mounted, metres. */
export function displacement(part: Part, apart: Apart): Vec3 {
  const { by, turn } = moves[part.index];
  const plate = smooth(apart.plate * 1.45 - turn * 0.15);
  let own = 0;
  if (part.model === "pu") own = smooth(apart.powerUnit * 1.55 - part.order * 0.12);
  if (part.model === "nk") own = smooth(apart.powerUnit * 1.55 - part.order * 0.06) * (part.assembly === "NK_GEARBOX" ? 0.95 : 0.8);
  const corner = part.assembly === "CORNER_FR" ? clamp(apart.corner) : 0;
  const axis = (i: 0 | 1 | 2) =>
    by[i] * plate + part.explode[i] * own + (part.explode[i] * 1.68 + part.assemblyExplode[i] * 1.1) * corner;
  return [axis(0), axis(1), axis(2)];
}

/** Things that turn: the wheels on the road and the steering wheel. */
export const PIVOTS: Vec3[] = [
  [0, 0, 0],
  [0, 0.72, 0.33],
  [0, -0.72, 0.33],
  [-3.36, 0.7, 0.34],
  [-3.36, -0.7, 0.34],
  [-0.96, 0, 0.625],
];
const PIVOT_OF: Record<string, number> = { CORNER_FL: 1, CORNER_FR: 2, CORNER_RL: 3, CORNER_RR: 4, COCKPIT_WHEEL: 5 };
/** Index into `PIVOTS`; 0 means the part doesn't turn. */
export const pivotOf = (part: Part) => (part.model === "car" ? (PIVOT_OF[part.assembly] ?? 0) : 0);
