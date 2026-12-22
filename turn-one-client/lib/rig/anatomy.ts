import type { Part, Vec2 } from "./types";

export interface Assembly {
  name: string;
  /** One line on what it is, for someone who has never looked under the bodywork. */
  text: string;
  /** What Turn One Link reads from it. Only channels the protocol really carries. */
  recorded?: string;
  /** The part its label points at. */
  anchor: string;
  match: RegExp;
  /** Where the label sits from the anchor, in pixels on an 860 px high screen. */
  label: Vec2;
}

/** The exploded car, front to back. Every part of every model belongs to exactly one of these. */
export const ANATOMY: Assembly[] = [
  {
    name: "Front wing",
    text: "The first part to meet the air. In 2026 its flaps open on the straights.",
    anchor: "WING_F_endplate_r",
    match: /^WING_F/,
    label: [30, 72],
  },
  {
    name: "Nose",
    text: "Carries the front wing and takes the first hit in a crash.",
    anchor: "BODY_nose",
    match: /^BODY_nose/,
    label: [70, -120],
  },
  {
    name: "Tyres and brakes",
    text: "The only parts that touch the road.",
    recorded: "brake temperature on ACC and F1 25, tyre compound and age on F1 25",
    anchor: "CORNER_FR_tyre",
    match: /^CORNER/,
    label: [60, 104],
  },
  {
    name: "Suspension",
    text: "Keeps the tyres flat on the road while the car moves above them.",
    anchor: "SUSP_F_wishbones_r",
    match: /^SUSP/,
    label: [90, 120],
  },
  {
    name: "Steering wheel",
    text: "Everything the driver can change without letting go.",
    recorded: "steering and clutch",
    anchor: "COCKPIT_WHEEL_rim",
    match: /^COCKPIT_WHEEL/,
    label: [46, -104],
  },
  {
    name: "Survival cell",
    text: "The carbon shell around the driver. Everything else bolts to it.",
    recorded: "g in three directions",
    anchor: "BODY_antennas",
    match: /survival|halo|windscreen|_tub|mirror|antenna/,
    label: [56, -120],
  },
  {
    name: "Bodywork",
    text: "Guides air around the car and into the radiators.",
    anchor: "BODY_engine_cover",
    match: /engine_cover|sidepod|intake/,
    label: [120, -60],
  },
  {
    name: "Power unit",
    text: "A V6 turbo, an electric motor and the battery that feeds it.",
    recorded: "rpm and fuel, plus the charge left on F1 25",
    anchor: "PU_PLENUM",
    match: /^PU_|AIRBOX/,
    label: [-250, -250],
  },
  {
    name: "Radiators",
    text: "Cool the water, the oil and the air going into the engine.",
    anchor: "NK_COOLING_R",
    match: /COOLING/,
    label: [-120, 190],
  },
  {
    name: "Gearbox",
    text: "Eight gears, and the rear suspension bolts straight to it.",
    recorded: "the gear you are in",
    anchor: "NK_GEARBOX",
    match: /GEARBOX|TAILPIPE|exhaust/,
    label: [-60, 170],
  },
  {
    name: "Floor",
    text: "Works with the road to pull the car down.",
    anchor: "CHASSIS_floor",
    match: /floor|plank/,
    label: [-10, 110],
  },
  {
    name: "Rear wing",
    text: "Presses the rear tyres into the road, then opens on the straights.",
    anchor: "WING_R_main",
    match: /^WING_R|rearlight/,
    label: [-30, -90],
  },
];

export const assemblyOf = (part: Part) => ANATOMY.findIndex((a) => a.match.test(part.name));
