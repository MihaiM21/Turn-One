import { expect, it } from "vitest"
import { cornerName } from "@/lib/plots/corner-name"

it("names a corner without a number by its place on the lap", () => {
  // Singapore 2026, qualifying, Verstappen and Norris: the API can't tell which corner the one after T9 is.
  const corners = [{ number: 9, apex_distance_m: 2320 }, { number: null, apex_distance_m: 2548.4 }, { number: 10, apex_distance_m: 2790 }]
  expect(corners.map(cornerName)).toEqual(["T9", "2.5 km", "T10"])
})
