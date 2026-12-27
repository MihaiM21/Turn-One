import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { readSnapshot, writeSnapshot } from "@/lib/f1/snapshot"

let home: string
const folder = () => join(home, ".next", "cache", "f1-snapshots")

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "f1-snapshot-"))
  vi.spyOn(process, "cwd").mockReturnValue(home)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  rmSync(home, { recursive: true, force: true })
})

it("gives back what was saved, the newest of it, and leaves no half files", async () => {
  expect(readSnapshot("catalog-2026")).toBeNull()
  await writeSnapshot("catalog-2026", { at: 1000, value: { year: 2026 } })
  await writeSnapshot("catalog-2026", { at: 2000, value: { year: 2026, events: [] } })
  expect(readSnapshot("catalog-2026")).toEqual({ at: 2000, value: { year: 2026, events: [] } })
  expect(readdirSync(folder())).toEqual(["catalog-2026.json"])
})

it("starts from nothing when the file is broken or from another version", () => {
  mkdirSync(folder(), { recursive: true })
  for (const text of ['{"version":1,"at":1000,"val', "null", '{"version":0,"at":1000,"value":{}}', '{"version":1,"value":{}}', '{"version":1,"at":1000,"value":null}']) {
    writeFileSync(join(folder(), "latest.json"), text)
    expect(readSnapshot("latest"), text).toBeNull()
  }
})

it("doesn't believe a time that is still to come", async () => {
  await writeSnapshot("latest", { at: Date.now() + 86_400_000, value: 1 })
  expect(readSnapshot("latest")?.at).toBeLessThanOrEqual(Date.now())
})

it("stays out of a build", async () => {
  await writeSnapshot("latest", { at: 1000, value: 1 })
  vi.stubEnv("NEXT_PHASE", "phase-production-build")
  expect(readSnapshot("latest")).toBeNull()
  await writeSnapshot("latest", { at: 2000, value: 2 })
  vi.unstubAllEnvs()
  expect(readSnapshot("latest")?.value).toBe(1)
})

it("carries on when the disk can't be written", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  writeFileSync(join(home, ".next"), "a file where the folder should be")
  await expect(writeSnapshot("latest", { at: 1, value: 1 })).resolves.toBeUndefined()
  expect(warn).toHaveBeenCalledOnce()
})
