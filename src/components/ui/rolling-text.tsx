"use client"

import { AnimatePresence, motion, type Variants } from "motion/react"

import { DURATION, EASE_OUT, ROLL_BLUR, ROLL_HANDOFF, ROLL_STAGGER, SPRING_SWAP, useReducedMotionSafe } from "@/lib/motion"
import { cn } from "@/lib/utils"

type Roll = { delay: number; from: string; to: string }

const letterVariants: Variants = {
  initial: ({ from }: Roll) => ({ opacity: 0, y: from, filter: ROLL_BLUR }),
  animate: ({ delay }: Roll) => ({
    opacity: 1,
    y: "0%",
    filter: "blur(0px)",
    // Wait for the outgoing letters to clear so old and new never overlap.
    transition: { ...SPRING_SWAP, delay: ROLL_HANDOFF + delay },
  }),
  exit: ({ delay, to }: Roll) => ({
    opacity: 0,
    y: to,
    filter: ROLL_BLUR,
    transition: { duration: DURATION.fast, ease: EASE_OUT, delay: delay * 0.5 },
  }),
}

/** Text that rolls letter by letter, through a short blur, whenever it changes. */
function RollingText({ children, direction = "up", className }: {
  children: string
  /** Which way new text travels in. */
  direction?: "up" | "down"
  className?: string
}) {
  const reduce = useReducedMotionSafe()
  const from = direction === "up" ? "105%" : "-105%"
  const to = direction === "up" ? "-105%" : "105%"

  return (
    <span data-slot="rolling-text" className={cn("relative inline-block overflow-hidden align-bottom whitespace-nowrap", className)}>
      {/* Holds the line's size with the same inline-block letters the roll uses, so kerning never clips a glyph. */}
      <span className="invisible inline-block whitespace-pre" aria-hidden>
        {children.split("").map((char, index) => <span key={index} className="inline-block whitespace-pre">{char}</span>)}
      </span>
      <span className="sr-only">{children}</span>
      <AnimatePresence initial={false}>
        {reduce ? (
          <motion.span
            key={children}
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0 } }}
            transition={{ duration: DURATION.fast }}
            className="absolute top-0 left-0 whitespace-pre"
          >
            {children}
          </motion.span>
        ) : (
          <motion.span key={children} aria-hidden initial="initial" animate="animate" exit="exit" className="absolute top-0 left-0 inline-block whitespace-pre">
            {children.split("").map((char, index) => (
              <motion.span key={index} custom={{ delay: index * ROLL_STAGGER, from, to }} variants={letterVariants} className="inline-block whitespace-pre">
                {char}
              </motion.span>
            ))}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

export { RollingText }
