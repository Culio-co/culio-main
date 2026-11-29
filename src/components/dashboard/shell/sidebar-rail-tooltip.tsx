"use client"

/* One tooltip for the whole collapsed rail. Anything inside with `data-rail-tip="Label"` gets it.
 *
 *  ENTER   the tip appears on the hovered item, in place: opacity 0 → 1, blur 6 → 0, scale .94 → 1
 *  MOVE    it glides to the next item and resizes to its label (spring .42s, no bounce) while the
 *          label rolls like a ticker in the direction of travel, then a soft shine passes over it
 *  LEAVE   90ms grace so crossing the gap between items never blinks, then it fades where it is
 *
 * Everything runs on motion values, so a move can be interrupted mid flight. The tip is always
 * mounted: coming back mid fade picks up where it is. Reduced motion: no glide, roll or shine. */

import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  type SyntheticEvent,
} from "react"
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
} from "motion/react"

const ROLL = 90 // percent of the tip's height the label travels
const GLIDE = { type: "spring", visualDuration: 0.42, bounce: 0 } as const
const TICKER = { type: "spring", visualDuration: 0.42, bounce: 0 } as const
const ENTER = { duration: 0.26, ease: [0.16, 1, 0.3, 1] } as const
const LEAVE = { duration: 0.32, ease: [0.4, 0, 0.2, 1] } as const
const SHINE = { duration: 0.9, ease: [0.45, 0, 0.2, 1], delay: 0.04 } as const
const GRACE = 90

const labelClass = "px-4 text-[0.9375rem] font-medium whitespace-nowrap"
const rollVariants = {
  from: (direction: number) => ({
    y: `${direction * ROLL}%`,
    opacity: direction ? 0 : 1,
    filter: direction ? "blur(3px)" : "blur(0px)",
  }),
  at: { y: "0%", opacity: 1, filter: "blur(0px)" },
  to: (direction: number) => ({ y: `${direction * -ROLL}%`, opacity: 0, filter: "blur(3px)" }),
}

const getTooltipTrigger = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-rail-tip]") : null

function TooltipLabel({ text, reduced }: { text: string; reduced: boolean | null }) {
  const position = useMotionValue(reduced ? 0 : 100)
  const backgroundPosition = useMotionTemplate`${position}% 0`

  useEffect(() => {
    if (reduced) return
    const shine = animate(position, 0, SHINE)
    return () => shine.stop()
  }, [position, reduced])

  return (
    <motion.span
      className="bg-[linear-gradient(100deg,#fff_0%,#fff_38%,#ffe3c7_45%,#ffc994_50%,#ffe3c7_55%,#fff_62%,#fff_100%)]
                 bg-size-[320%_100%] bg-clip-text bg-no-repeat text-transparent
                 motion-reduce:bg-none motion-reduce:text-primary-foreground"
      style={{ backgroundPosition }}
    >
      {text}
    </motion.span>
  )
}

export function SidebarRailTooltip({
  enabled,
  children,
}: {
  enabled: boolean
  children: ReactNode
}) {
  const reduced = useReducedMotion()
  const [label, setLabel] = useState("")
  const [direction, setDirection] = useState(0)
  const tipRef = useRef<HTMLDivElement>(null)
  const sizerRef = useRef<HTMLSpanElement>(null)
  const hovered = useRef<HTMLElement | null>(null)
  const pressed = useRef<HTMLElement | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const visible = useRef(false)
  const targetY = useRef(0)

  const y = useMotionValue(0)
  const width = useMotionValue(0)
  const opacity = useMotionValue(0)
  const blur = useMotionValue(6)
  const scale = useMotionValue(0.94)
  const filter = useMotionTemplate`blur(${blur}px)`

  function cancelHide() {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = null
  }

  function showTooltip(item: HTMLElement) {
    const host = tipRef.current?.offsetParent
    const sizer = sizerRef.current
    const text = item.dataset.railTip
    if (!enabled || !host || !sizer || !text) return
    cancelHide()

    const box = item.getBoundingClientRect()
    const nextY = box.top + box.height / 2 - host.getBoundingClientRect().top - host.clientTop
    sizer.textContent = text
    const nextWidth = sizer.offsetWidth
    // Appearing from nothing: no slide, fade in place.
    const fresh = !visible.current && opacity.get() < 0.2

    if (fresh || reduced) {
      y.jump(nextY)
      width.jump(nextWidth)
    } else {
      animate(y, nextY, GLIDE)
      animate(width, nextWidth, GLIDE)
    }
    const travel = Math.sign(nextY - targetY.current)
    setDirection((current) => (fresh || reduced ? 0 : travel || current))
    setLabel(text)
    targetY.current = nextY

    if (!visible.current) {
      visible.current = true
      animate(opacity, 1, ENTER)
      animate(blur, 0, ENTER)
      animate(scale, 1, ENTER)
    }
  }

  function hideTooltip(after = GRACE) {
    cancelHide()
    hideTimer.current = setTimeout(() => {
      visible.current = false
      animate(opacity, 0, LEAVE)
      animate(blur, 6, LEAVE)
      animate(scale, 0.97, LEAVE)
    }, after)
  }

  useEffect(() => {
    if (enabled) return
    // The sidebar is opening underneath: get out of its way rather than fade over it.
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = null
    visible.current = false
    animate(opacity, 0, { duration: 0.12 })
    animate(blur, 6, { duration: 0.12 })
    animate(scale, 0.97, { duration: 0.12 })
  }, [enabled, opacity, blur, scale])

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current)
    },
    [],
  )

  function onPointerOver(event: PointerEvent) {
    if (event.pointerType === "touch") return
    const item = getTooltipTrigger(event.target)
    if (!item || item === hovered.current) return
    hovered.current = item
    if (item !== pressed.current) showTooltip(item)
  }

  function onPointerOut(event: PointerEvent) {
    const item = hovered.current
    if (!item || (event.relatedTarget instanceof Node && item.contains(event.relatedTarget))) return
    hovered.current = null
    if (pressed.current === item) pressed.current = null
    hideTooltip()
  }

  // A click opens a menu, a page or the sidebar itself, so the tip steps aside until the pointer returns.
  function onClick(event: SyntheticEvent) {
    const item = getTooltipTrigger(event.target)
    if (!item) return
    if (hovered.current === item) pressed.current = item
    hideTooltip(0)
  }

  function onFocus(event: FocusEvent) {
    const item = getTooltipTrigger(event.target)
    if (item && event.target.matches(":focus-visible")) showTooltip(item)
  }

  function onScroll() {
    hovered.current = null
    hideTooltip(0)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="contents"
        onPointerOver={onPointerOver}
        onPointerOut={onPointerOut}
        onClickCapture={onClick}
        onFocus={onFocus}
        onBlur={() => hideTooltip()}
        onScrollCapture={onScroll}
      >
        {children}
      </div>
      <motion.div
        ref={tipRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-[calc(var(--sidebar-width-icon)+0.25rem)] z-40 hidden h-10
                   origin-left -translate-y-1/2 will-change-[transform,opacity,filter] md:block"
        style={{ y, opacity, filter, scale }}
      >
        <span className="absolute top-1/2 -left-1.5 size-3 -translate-y-1/2 rotate-45 rounded-xs bg-primary" />
        <motion.div
          className="relative h-full overflow-hidden rounded-lg bg-primary
                     shadow-[0_6px_16px_-6px_color-mix(in_oklab,var(--primary)_55%,transparent)]"
          style={{ width }}
        >
          <AnimatePresence initial={false} custom={direction}>
            <motion.div
              key={label}
              custom={direction}
              variants={rollVariants}
              initial="from"
              animate="at"
              exit="to"
              transition={reduced ? { duration: 0 } : TICKER}
              className={`absolute inset-0 flex items-center ${labelClass}`}
            >
              <TooltipLabel text={label} reduced={reduced} />
            </motion.div>
          </AnimatePresence>
        </motion.div>
        <span ref={sizerRef} className={`invisible absolute top-0 left-0 ${labelClass}`} />
      </motion.div>
    </MotionConfig>
  )
}
