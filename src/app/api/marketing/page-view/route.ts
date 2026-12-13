import { isIP } from "node:net"
import type { NextRequest } from "next/server"

import { META_PIXEL_ID } from "@/lib/meta-pixel-config"

const marketingOrigins = new Set(["https://culio.co", "https://www.culio.co"])
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i

function homepageForRequest(request: NextRequest) {
  const origin = request.headers.get("origin")
  const referrer = request.headers.get("referer")
  if (!origin || !marketingOrigins.has(origin) || !referrer) return null
  try {
    const url = new URL(referrer)
    return url.origin === origin && url.pathname === "/" ? new URL("/", origin) : null
  } catch {
    return null
  }
}

function metaCookie(request: NextRequest, name: "_fbp" | "_fbc") {
  const value = request.cookies.get(name)?.value
  return value && /^fb\.\d+\.\d{13}\.[\w-]{1,512}$/.test(value) ? value : undefined
}

export async function POST(request: NextRequest) {
  const homepage = homepageForRequest(request)
  if (!homepage) return new Response(null, { status: 403 })

  // c15t serializes granted categories in the v2 consent cookie, such as c.marketing:1.
  const consent = request.cookies.get("c15t")?.value
  if (!consent?.split(",").includes("c.marketing:1")) {
    return new Response(null, { status: 204 })
  }

  const token = process.env.META_CONVERSIONS_API_TOKEN
  if (!token) return new Response(null, { status: 204 })

  const event = await request.json().catch(() => null) as { eventId?: unknown } | null
  if (typeof event?.eventId !== "string" || !uuid.test(event.eventId)) {
    return new Response(null, { status: 400 })
  }

  const userAgent = request.headers.get("user-agent")
  const ip = request.headers.get("x-vercel-forwarded-for")
  const clientIp = ip && isIP(ip) ? ip : undefined
  const fbp = metaCookie(request, "_fbp")
  const fbc = metaCookie(request, "_fbc")
  if (!userAgent || !(clientIp || fbp || fbc)) return new Response(null, { status: 204 })

  try {
    const response = await fetch(`https://graph.facebook.com/v26.0/${META_PIXEL_ID}/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        data: [{
          event_name: "PageView",
          event_time: Math.floor(Date.now() / 1000),
          event_id: event.eventId,
          action_source: "website",
          event_source_url: homepage.href,
          user_data: {
            client_user_agent: userAgent,
            client_ip_address: clientIp,
            fbp,
            fbc,
          },
        }],
      }),
    })
    const result = response.ok
      ? await response.json().catch(() => null) as { events_received?: number } | null
      : null
    if (result?.events_received === 1) return new Response(null, { status: 202 })
    console.warn("Meta Conversions API rejected a PageView", response.status)
  } catch {
    console.warn("Meta Conversions API PageView request failed")
  }
  return new Response(null, { status: 502 })
}
