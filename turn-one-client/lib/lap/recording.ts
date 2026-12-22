import raw from "@/public/samples/sample-lap.json";

/** A lap exported from a Turn One Link log, on a fixed distance grid, next to the lap it is compared with. */
export interface Recording {
  note: string;
  sim: string;
  track: string;
  car: string | null;
  trackLengthM: number;
  recordedAt: string;
  stepM: number;
  lap: { number: number; timeMs: number; sectorsMs: number[] };
  ref: { number: number; timeMs: number; sectorsMs: number[] };
  map: { x: number[]; y: number[] };
  channels: {
    speed: number[];
    throttle: number[];
    brake: number[];
    gear: number[];
    refSpeed: number[];
    /** Seconds; positive = the shown lap is behind its reference at that distance. */
    deltaS: number[];
  };
}

/** The real lap the public site shows. */
export const SAMPLE_RECORDING = raw as Recording;
