import { describe, expect, it } from "vitest";

import { perDriver } from "@/lib/plots/per-driver";

describe("asking for each driver", () => {
  it("keeps their order, asks for four at a time and tries again once", async () => {
    let [now, most] = [0, 0];
    const asked: string[] = [];
    const answers = await perDriver(
      ["VER", "HAM", "NOR", "RUS", "ALB", "OCO"],
      async (driver) => {
        most = Math.max(most, ++now);
        await new Promise((r) => setTimeout(r, 2));
        now--;
        asked.push(driver);
        if (driver === "OCO" || (driver === "HAM" && asked.filter((d) => d === "HAM").length === 1)) throw new Error("no");
        return driver;
      },
      1,
    );
    expect(answers).toEqual(["VER", "HAM", "NOR", "RUS", "ALB"]);
    expect(most).toBeLessThanOrEqual(4);
    expect(asked.filter((d) => d === "OCO")).toHaveLength(2);
  });

  it("says what went wrong when nobody has an answer", async () => {
    await expect(perDriver(["VER"], () => Promise.reject(new Error("The service is busy.")), 1)).rejects.toThrow("The service is busy.");
    expect(await perDriver([], async () => 1)).toEqual([]);
  });
});
