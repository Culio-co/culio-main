"use client"

import { useConsentManager } from "@c15t/nextjs/client"
import { useEffect, useRef } from "react"

import { CONSENT_COOKIE_NAME, hasSavedMarketingConsent, META_PIXEL_ID as pixelId } from "@/lib/meta-pixel-config"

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

type PageView = { eventId?: string; serverSent: boolean }

function scheduleServerPageView(view: PageView) {
  const { eventId } = view
  if (!eventId || view.serverSent) return

  const prefix = `${CONSENT_COOKIE_NAME}=`
  const sendIfConsented = () => {
    const saved = document.cookie.split(/;\s*/).find((cookie) => cookie.startsWith(prefix))
    if (!hasSavedMarketingConsent(saved?.slice(prefix.length))) return false

    view.serverSent = true
    void fetch("/api/marketing/page-view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId }),
      keepalive: true,
    }).catch(() => {
      // The browser event can still be delivered when the server request fails.
    })
    return true
  }

  if (sendIfConsented()) return
  // c15t updates its React state before the consent request persists the cookie.
  const deadline = Date.now() + 8000
  const timer = window.setInterval(() => {
    if (Date.now() >= deadline || sendIfConsented()) window.clearInterval(timer)
  }, 100)
  return () => window.clearInterval(timer)
}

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
  const pageView = useRef<PageView | null>(null)

  useEffect(() => {
    if (!allowed) {
      pageView.current = null
      return
    }

    const pixel = getPixel()
    pixel("consent", "grant")
    if (!initialized) {
      pixel("set", "autoConfig", false, pixelId)
      pixel("init", pixelId)
      initialized = true
    }
    if (!pageView.current) {
      const eventId = globalThis.crypto?.randomUUID?.()
      pageView.current = { eventId, serverSent: false }
      if (eventId) {
        pixel("trackSingle", pixelId, "PageView", {}, { eventID: eventId })
      } else {
        pixel("trackSingle", pixelId, "PageView")
      }
    }

    const stopWaiting = scheduleServerPageView(pageView.current)
    return () => {
      stopWaiting?.()
      pixel("consent", "revoke")
    }
  }, [allowed])

  return null
}
