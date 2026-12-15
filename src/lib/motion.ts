"use client"

import { useReducedMotion } from "motion/react"
import { useSyncExternalStore } from "react"

/**
 * Shared motion tokens for animated controls (calendar, date picker, rolling text),
 * so they move as one. Transforms drop for reduced-motion users; opacity stays.
 */

/** Default curve for entrances and colour or opacity changes. */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const

/** Durations in seconds. Exits use `fast` so they always outrun entrances. */
export const DURATION = { fast: 0.14, base: 0.22, slow: 0.34 } as const

/** Text and icons trading places inside a control. */
export const SPRING_SWAP = { type: "spring", stiffness: 440, damping: 30, mass: 0.55 } as const

/** Indicators and bands gliding between positions. */
export const SPRING_LAYOUT = { type: "spring", stiffness: 380, damping: 32, mass: 0.6 } as const

/** Marks that land with a small overshoot. */
export const SPRING_POP = { type: "spring", stiffness: 520, damping: 20, mass: 0.5 } as const

/** Blur applied to content while it rolls in or out. */
export const ROLL_BLUR = "blur(6px)"

/** Delay between letters in a rolling label, in seconds. */
export const ROLL_STAGGER = 0.022

/** How long new rolling content waits for the old to clear, in seconds. */
export const ROLL_HANDOFF = DURATION.fast * 0.75

const subscribeNoop = () => () => {}

/**
 * `useReducedMotion` that is safe to branch markup on: the hydration render reports
 * `false` like the server did, and the real preference applies on the next render.
 */
export function useReducedMotionSafe() {
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false)
  const reduce = useReducedMotion()
  return hydrated && reduce === true
}
