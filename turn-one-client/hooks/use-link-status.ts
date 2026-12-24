"use client"

import { useEffect, useState } from "react"

import { listDevices } from "@/lib/simracing/devices"
import { summariseDevices, type LinkStatus } from "@/lib/simracing/link-status"

/** Paired Link devices, refreshed every minute while the tab is visible. */
export function useLinkStatus(): LinkStatus {
  const [status, setStatus] = useState<LinkStatus>({ kind: "loading" })

  useEffect(() => {
    let cancelled = false
    const load = () => {
      if (document.visibilityState === "hidden") return
      listDevices()
        .then((devices) => !cancelled && setStatus(summariseDevices(devices)))
        .catch(() => !cancelled && setStatus({ kind: "offline", device: null }))
    }
    load()
    const id = window.setInterval(load, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [])

  return status
}
