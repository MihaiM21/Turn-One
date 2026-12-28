// What the server knew about F1 when it stopped, for the server that starts next.
//
// Next's data cache can't do this: it only works while a page or a route is being
// answered, and the catalogs are read at start (instrumentation.ts), before anybody
// asks. Without a snapshot every deploy starts from nothing, for about two minutes.
//
// The files are in .next/cache, which docker-compose.yml keeps between deploys
// (volume client-cache). Losing them costs one slow start, so nothing here throws.

import { readFileSync } from "node:fs"
import { mkdir, rename, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

/** Raise it when what is saved changes, in shape or in order: older files are then ignored. */
const VERSION = 2

export interface Snapshot<T> {
  /** When it was read from the API, in ms. */
  at: number
  value: T
}

// The marks keep the bundler from taking every .json of the project along, for a file it can't know.
const fileOf = (name: string) => join(/* turbopackIgnore: true */ process.cwd(), ".next", "cache", "f1-snapshots", `${name}.json`)

/** A build must not put yesterday's data into its pages, nor leave any behind. */
const isBuild = () => process.env.NEXT_PHASE === "phase-production-build"

export function readSnapshot<T>(name: string): Snapshot<T> | null {
  if (isBuild()) return null
  try {
    const saved = JSON.parse(readFileSync(/* turbopackIgnore: true */ fileOf(name), "utf8")) as Partial<Snapshot<T>> & { version?: number }
    if (saved.version !== VERSION || typeof saved.at !== "number" || saved.value == null) return null
    // A clock that was wrong must not make old data look new for ever.
    return { at: Math.min(saved.at, Date.now()), value: saved.value }
  } catch {
    return null // there is none yet, or it was cut short
  }
}

export async function writeSnapshot<T>(name: string, { at, value }: Snapshot<T>): Promise<void> {
  if (isBuild()) return
  const file = fileOf(name)
  try {
    await mkdir(/* turbopackIgnore: true */ dirname(file), { recursive: true })
    // Written beside and then renamed: a server stopped half way leaves the old file whole.
    const half = `${file}.${process.pid}.tmp`
    await writeFile(/* turbopackIgnore: true */ half, JSON.stringify({ version: VERSION, at, value }))
    await rename(/* turbopackIgnore: true */ half, /* turbopackIgnore: true */ file)
  } catch (e) {
    console.warn(`[f1-snapshot] ${name} not saved:`, e instanceof Error ? e.message : e)
  }
}
