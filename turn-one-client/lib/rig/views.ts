import { ANATOMY, assemblyOf } from "./anatomy";
import type { Picture } from "./instrument";
import { clamp, mix, mix3 } from "./math";
import { PARTS } from "./parts";
import type { ModelName, Part, Vec2, Vec3 } from "./types";

type PartValue = (part: Part) => number;

/** A camera position and what is drawn from it: the still half of a `Picture`. */
export type View = Pick<
  Picture,
  "eye" | "target" | "shift" | "plate" | "powerUnit" | "corner" | "lift" | "road" | "nearSide" | "solid" | "ghost" | "shade" | "ink"
>;

export interface ViewLabel {
  part: string;
  text: string;
  /** From the part, in pixels on a wide screen; half that on a phone. */
  offset: Vec2;
}

interface ViewSpec extends Partial<View> {
  eye: Vec3;
  target: Vec3;
  shift: Vec2;
  /** Models that have to be there before this can be shown. */
  needs: ModelName[];
  labels?: ViewLabel[];
  /** Camera for narrow screens. */
  narrow?: { eye: Vec3; target?: Vec3 };
}

const always: PartValue = () => 1;
const never: PartValue = () => 0;

const isCar: PartValue = (p) => (p.model === "car" ? 1 : 0);
/** The car as it runs: its own gearbox and tailpipe are the detailed ones. */
const wholeCar: PartValue = (p) => (p.model === "car" || /^NK_(GEARBOX|TAILPIPE)/.test(p.name) ? 1 : 0);
const steeringWheel: PartValue = (p) => (p.assembly === "COCKPIT_WHEEL" ? 1 : 0);
const frontRightCorner: PartValue = (p) => (p.assembly === "CORNER_FR" ? 1 : 0);
const powerUnit: PartValue = (p) => (p.model === "pu" ? 1 : 0);
const underTheSkin: PartValue = (p) => 1 - isCar(p);

/** The rest of the car as a faint outline. */
const restOfCar =
  (shown: PartValue, strength: number): PartValue =>
  (p) =>
    p.model === "car" && !shown(p) ? strength : 0;
const carWithoutBodywork: PartValue = (p) => (p.model === "car" && !/engine_cover|sidepod/.test(p.name) ? 0.75 : 0);
/** What a driver can see from the seat. */
const cockpitView: PartValue = (p) =>
  /engine_cover|intake|sidepod|CORNER_R|WING_R|SUSP_R|floor|plank|exhaust|_tub/.test(p.name) ? 0 : restOfCar(steeringWheel, 0.62)(p);

/**
 * How lit each assembly of the exploded car is, 0 to 1. The director eases these towards the one the
 * reader has picked.
 */
export const spotlight: number[] = ANATOMY.map((_, i) => (i ? 0 : 1));
const assemblyIndex = PARTS.map(assemblyOf);
const lit = (part: Part) => spotlight[assemblyIndex[part.index]] ?? 0;

const SPECS = {
  /** The car on the lap. */
  drive: { eye: [4.3, -4.5, 1.25], target: [-1.35, 0, 0.42], shift: [0.36, -0.04], road: 1, solid: wholeCar, needs: ["car"] },
  /** Taken apart, as a plate. */
  plate: {
    eye: [2.7, -7.6, 3.7],
    target: [-1.95, 0, 0.6],
    shift: [0, 0.2],
    plate: 1,
    solid: always,
    shade: (p) => mix(0.3, 1.2, lit(p)),
    ink: (p) => mix(0.6, 1, lit(p)),
    needs: ["car", "pu", "nk"],
    narrow: { eye: [5.6, -3.9, 4.75], target: [-1.75, 0, 0.42] },
  },
  /** The steering wheel, from the driver's seat. */
  hands: {
    eye: [-1.5, 0, 0.82],
    target: [-1, 0, 0.635],
    shift: [0.42, -0.04],
    solid: steeringWheel,
    ghost: cockpitView,
    needs: ["car"],
    narrow: { eye: [-1.44, 0, 0.8] },
  },
  /** The front right corner, opened up. */
  grip: {
    eye: [2.15, -4.7, 1.12],
    target: [0.24, -2.35, 0.42],
    shift: [0.42, -0.02],
    corner: 0.95,
    solid: frontRightCorner,
    ghost: restOfCar(frontRightCorner, 0.55),
    needs: ["car"],
    labels: [
      { part: "CORNER_FR_tyre", text: "Tyre", offset: [-60, -190] },
      { part: "CORNER_FR_disc", text: "Brake disc", offset: [90, -150] },
      { part: "CORNER_FR_wheel_cover", text: "Wheel cover", offset: [-60, 150] },
    ],
  },
  /** The bodywork off, everything in its place. */
  bare: {
    eye: [-4.35, -3.05, 2.45],
    target: [-2.2, 0, 0.46],
    shift: [0.44, -0.02],
    solid: underTheSkin,
    ghost: carWithoutBodywork,
    needs: ["car", "pu", "nk"],
    labels: [
      { part: "PU_BANK_R", text: "Power unit", offset: [-150, -170] },
      { part: "NK_GEARBOX", text: "Gearbox", offset: [-20, 130] },
      { part: "NK_COOLING_R", text: "Radiators", offset: [150, 120] },
      { part: "NK_AIRBOX", text: "Air intake", offset: [110, -80] },
    ],
  },
  /** PU26 taken apart. */
  power: {
    eye: [-0.95, -3.3, 1.5],
    target: [-1.78, 0, 0.42],
    shift: [0.4, -0.02],
    powerUnit: 1,
    solid: powerUnit,
    needs: ["pu"],
    labels: [
      { part: "PU_ES", text: "Energy store", offset: [-60, 150] },
      { part: "PU_MGUK", text: "MGU-K", offset: [60, -90] },
      { part: "PU_TURBO", text: "Turbo", offset: [-70, -80] },
      { part: "PU_PLENUM", text: "Intake", offset: [110, -60] },
      { part: "PU_CRANKCASE", text: "V6", offset: [-150, 60] },
    ],
  },
  /** Side on, above centred text. */
  side: { eye: [-1.5, -8.6, 0.95], target: [-1.5, 0, 0.62], shift: [0, 0.26], road: 1, nearSide: 1, solid: wholeCar, needs: ["car"] },
  /** Side on, beside text. */
  profile: { eye: [-1.5, -10.5, 1], target: [-1.5, 0, 0.6], shift: [0.38, -0.02], road: 1, nearSide: 1, solid: wholeCar, needs: ["car"] },
  /** From behind. */
  chase: { eye: [-9.4, 0.7, 2.5], target: [-0.4, 0, 0.5], shift: [0.3, -0.02], road: 1, solid: wholeCar, needs: ["car", "nk"] },
  /** From above. */
  plan: {
    eye: [-1.6, -2.2, 8.6],
    target: [-1.52, 0, 0.3],
    shift: [0.36, -0.02],
    solid: underTheSkin,
    ghost: carWithoutBodywork,
    needs: ["car", "pu", "nk"],
  },
  /** PU26 whole, with TURN ONE lit on its cover. */
  engine: { eye: [-0.42, 1.72, 0.98], target: [-1.78, 0, 0.37], shift: [0.42, 0.02], solid: powerUnit, needs: ["pu"] },
} satisfies Record<string, ViewSpec>;

export type ViewName = keyof typeof SPECS;
export const VIEW_NAMES = Object.keys(SPECS) as ViewName[];
export const isViewName = (name: string): name is ViewName => name in SPECS;

const DEFAULTS = { plate: 0, powerUnit: 0, corner: 0, lift: 0, road: 0, nearSide: 0, ghost: never, shade: always, ink: always };

const spec = (name: ViewName): ViewSpec => SPECS[name];
export const labelsOf = (name: ViewName) => spec(name).labels ?? [];
export const needsOf = (name: ViewName) => spec(name).needs;

export function viewNamed(name: ViewName, narrow: boolean): View {
  const { narrow: onPhone, ...rest } = spec(name);
  return { solid: wholeCar, ...DEFAULTS, ...rest, ...(narrow ? onPhone : undefined) };
}

const NUMBERS = ["plate", "powerUnit", "corner", "lift", "road", "nearSide"] as const;

/** Part of the way from one view to another. Long moves arc over the car instead of through it. */
export function blendViews(a: View, b: View, k: number): View {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const eye = mix3(a.eye, b.eye, k);
  const distance = Math.hypot(a.eye[0] - b.eye[0], a.eye[1] - b.eye[1], a.eye[2] - b.eye[2]);
  const arc = distance > 2 ? Math.sin(Math.PI * k) * Math.min(1.2, distance * 0.12) : 0;
  const between =
    (x: PartValue, y: PartValue): PartValue =>
    (p) =>
      mix(x(p), y(p), k);
  const out: View = {
    ...b,
    eye: [eye[0], eye[1], eye[2] + arc],
    target: mix3(a.target, b.target, k),
    shift: [mix(a.shift[0], b.shift[0], k), mix(a.shift[1], b.shift[1], k)],
    solid: between(a.solid, b.solid),
    ghost: between(a.ghost, b.ghost),
    shade: between(a.shade, b.shade),
    ink: between(a.ink, b.ink),
  };
  for (const key of NUMBERS) out[key] = mix(a[key], b[key], k);
  return out;
}

/** Text stands beside the drawing from this width, and under it below. The `stage:` breakpoint in globals.css. */
export const WIDE = "(min-width: 56.25rem)";

export interface Framing {
  width: number;
  height: number;
  narrow: boolean;
  /** Top of the text on a phone, as a share of the screen height: the drawing keeps above it. */
  textTop: number;
  /** Mouse position, -1 to 1 each way. */
  mouse: Vec2;
}

/** Fits a view to the screen: further away when there is less room, and leaning a little after the mouse. */
export function frameView(view: View, { width, height, narrow, textTop, mouse }: Framing): Pick<View, "eye" | "target" | "shift" | "nearSide"> {
  const aspect = width / height;
  const tight = narrow ? Math.max(1, Math.min(1.22, 0.4 / (textTop - 0.06))) : 1;
  const wide = view.eye[1] < -7 || view.plate > 0.6;
  const further = narrow ? Math.max(1, (1.02 / aspect) * (wide ? 0.98 : 0.86) * tight) : Math.max(1, 1.62 / aspect);
  const turn = mouse[0] * 0.09;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const d = view.eye.map((v, i) => (v - view.target[i]) * further);
  return {
    target: view.target,
    eye: [
      view.target[0] + d[0] * c - d[1] * s,
      view.target[1] + d[0] * s + d[1] * c,
      Math.max(0.25, view.target[2] + d[2] - mouse[1] * 0.35),
    ],
    shift: narrow ? [0, 1 - (textTop + 0.085)] : view.shift,
    // On a phone the near side of the track would run through the car, except from straight behind.
    nearSide: narrow ? clamp(-view.eye[1] / 2) : view.nearSide,
  };
}
