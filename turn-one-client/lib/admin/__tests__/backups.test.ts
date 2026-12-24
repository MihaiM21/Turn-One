import { describe, expect, it } from "vitest";

import { contentsOf, formatBytes, leftOutLine, type Backup, type BackupPart } from "@/lib/admin/backups";

const part = (id: BackupPart["id"], state: BackupPart["state"], problem: string | null = null): BackupPart => ({ id, state, sizeBytes: null, problem });
const backup = (parts: BackupPart[], isComplete = true): Backup => ({ id: "b", origin: "made", originDetail: null, turnOneVersion: null, dataFrom: null, restore: { isPossible: true, problem: null }, state: "ready", isComplete, createdAt: "", finishedAt: null, createdBy: "admin", sizeBytes: 1, sha256: null, problem: null, parts });

describe("what a backup holds", () => {
  it("is everything when all three are in it", () => {
    expect(contentsOf(backup([part("postgres", "done"), part("influx", "done"), part("uploads", "done")])).text).toBe("Everything");
  });

  it("names what is missing, with why", () => {
    const made = backup([part("postgres", "done"), part("influx", "failed", "InfluxDB didn't answer."), part("uploads", "done")], false);
    expect(contentsOf(made)).toEqual({ text: "Without raw data", isProblem: true, reason: "InfluxDB didn't answer." });
  });

  it("doesn't call a choice a problem", () => {
    expect(contentsOf(backup([part("postgres", "done"), part("uploads", "done")]))).toEqual({ text: "Without raw data", isProblem: false, reason: null });
    expect(leftOutLine(new Set(["influx"]))).toBe("The next one is made without raw data.");
    expect(leftOutLine(new Set())).toBeNull();
  });
});

it("writes sizes", () => {
  expect(formatBytes(812)).toBe("812 B");
  expect(formatBytes(1_500_000)).toBe("1.4 MB");
  expect(formatBytes(41 * 1024 ** 3)).toBe("41 GB");
});
