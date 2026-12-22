"use client";

import { LAP } from "@/lib/lap/sample";

import { LapDesk } from "./desk";

export function SampleLapDesk() {
  return <LapDesk lap={LAP} title={`Sample: Paul Ricard, lap ${LAP.number}`} against={`against lap ${LAP.refNumber}`} />;
}
