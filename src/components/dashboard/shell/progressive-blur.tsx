"use client"

import { useEffect, useState, type RefObject } from "react"

import { cn } from "@/lib/utils"

// Overlapping masks deepen the blur toward the bottom edge.
const blurLayers = [
  "backdrop-blur-[1px] mask-[linear-gradient(to_bottom,transparent_0%,black_16%,black_32%,transparent_48%)]",
  "backdrop-blur-[2px] mask-[linear-gradient(to_bottom,transparent_16%,black_32%,black_48%,transparent_64%)]",
  "backdrop-blur-[4px] mask-[linear-gradient(to_bottom,transparent_32%,black_48%,black_64%,transparent_80%)]",
  "backdrop-blur-[8px] mask-[linear-gradient(to_bottom,transparent_48%,black_64%,black_80%,transparent_92%)]",
  "backdrop-blur-[16px] mask-[linear-gradient(to_bottom,transparent_64%,black_80%,black_92%,transparent_100%)]",
  "backdrop-blur-[28px] mask-[linear-gradient(to_bottom,transparent_80%,black_92%,black_100%)]",
]

/** Sits over the bottom of a positioned box and blurs whatever scrolls beneath it. */
export function ProgressiveBlur({
  className,
  tint = "from-card/35",
}: {
  className?: string
  /** The colour the bottom edge fades toward; match it to the surface underneath. */
  tint?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-24", className)}
    >
      <div className="absolute inset-0 hidden supports-backdrop-filter:block">
        {blurLayers.map((layer) => (
          <div key={layer} className={cn("absolute inset-0", layer)} />
        ))}
      </div>
      <div className={cn("absolute inset-0 bg-linear-to-t to-transparent to-70%", tint)} />
    </div>
  )
}

/** Reports whether the end marker is still below the visible scroll area. */
export function useMoreBelow(
  scrollerRef: RefObject<HTMLElement | null>,
  endRef: RefObject<HTMLElement | null>,
) {
  const [moreBelow, setMoreBelow] = useState(false)

  useEffect(() => {
    const scroller = scrollerRef.current
    const end = endRef.current
    if (!scroller || !end) return

    // Clear the blur just before the end so the final lines are easy to read.
    const observer = new IntersectionObserver(([entry]) => setMoreBelow(!entry.isIntersecting), {
      root: scroller,
      rootMargin: "0px 0px 64px 0px",
    })
    observer.observe(end)
    return () => observer.disconnect()
  }, [scrollerRef, endRef])

  return moreBelow
}
