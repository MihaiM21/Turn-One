import type { LinkDevice } from "@/lib/simracing/devices"

/** A device counts as online if Link reported in within this window. */
const ONLINE_WINDOW_MS = 5 * 60 * 1000

export type LinkStatus =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "online"; device: LinkDevice }
  | { kind: "offline"; device: LinkDevice | null }

export const isOnline = (device: LinkDevice, now = Date.now()): boolean => device.lastSeenAt !== null && now - Date.parse(device.lastSeenAt) < ONLINE_WINDOW_MS

export function summariseDevices(devices: LinkDevice[], now = Date.now()): LinkStatus {
  if (devices.length === 0) return { kind: "none" }
  const seen = devices
    .filter((d) => d.lastSeenAt)
    .sort((a, b) => Date.parse(b.lastSeenAt!) - Date.parse(a.lastSeenAt!))
  const latest = seen[0] ?? null
  if (latest && isOnline(latest, now)) return { kind: "online", device: latest }
  return { kind: "offline", device: latest }
}

export function formatLastSeen(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never seen"
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60000))
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}
