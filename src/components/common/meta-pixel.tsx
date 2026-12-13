"use client"

import { useConsentManager } from "@c15t/nextjs/client"
import { useEffect, useRef } from "react"

import { META_PIXEL_ID as pixelId } from "@/lib/meta-pixel-config"

type PixelCommand = [string, ...(string | boolean | { eventID: string } | Record<string, never>)[]]
type Pixel = {
  (...command: PixelCommand): void
  callMethod?: (...command: PixelCommand) => void
  queue?: PixelCommand[]
  push?: Pixel
  loaded?: boolean
  version?: string
}

let initialized = false

function getPixel() {
  const browser = window as Window & { fbq?: Pixel; _fbq?: Pixel }
  if (browser.fbq) return browser.fbq

  const queue: PixelCommand[] = []
  const pixel: Pixel = (...command) => {
    if (pixel.callMethod) pixel.callMethod(...command)
    else queue.push(command)
  }
  pixel.queue = queue
  pixel.push = pixel
  pixel.loaded = true
  pixel.version = "2.0"
  browser.fbq = pixel
  browser._fbq ??= pixel

  const script = document.createElement("script")
  script.async = true
  script.src = "https://connect.facebook.net/en_US/fbevents.js"
  document.head.append(script)
  return pixel
}

export function MetaPixel() {
  const { hasConsentFor } = useConsentManager()
  const allowed = hasConsentFor("marketing")
  const tracked = useRef(false)

  useEffect(() => {
    if (!allowed) {
      tracked.current = false
      return
    }

    const pixel = getPixel()
    pixel("consent", "grant")
    if (!initialized) {
      pixel("set", "autoConfig", false, pixelId)
      pixel("init", pixelId)
      initialized = true
    }
    if (!tracked.current) {
      tracked.current = true
      const eventId = globalThis.crypto?.randomUUID?.()
      if (eventId) {
        pixel("trackSingle", pixelId, "PageView", {}, { eventID: eventId })
        void fetch("/api/marketing/page-view", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId }),
          keepalive: true,
        }).catch(() => {
          // The browser event can still be delivered when the server request fails.
        })
      } else {
        pixel("trackSingle", pixelId, "PageView")
      }
    }

    return () => pixel("consent", "revoke")
  }, [allowed])

  return null
}
