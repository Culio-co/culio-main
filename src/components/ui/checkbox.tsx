"use client"

import { useEffect, useRef } from "react"
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react"
import { cn } from "@/lib/utils"

/** Box at rest: a soft squircle in a 28 by 28 box. */
const REST_PATH =
  "M3.5 8.49964C3.5 5.73822 5.73822 3.5 8.49964 3.5C10.3275 3.5 12.3499 3.5 14 3.5C15.6501 3.5 17.6725 3.5 19.5004 3.5C22.2618 3.5 24.5 5.73822 24.5 8.49964C24.5 10.3275 24.5 12.3499 24.5 14C24.5 15.6501 24.5 17.6725 24.5 19.5004C24.5 22.2618 22.2618 24.5 19.5004 24.5C17.6725 24.5 15.6501 24.5 14 24.5C12.3499 24.5 10.3275 24.5 8.49964 24.5C5.73822 24.5 3.5 22.2618 3.5 19.5004C3.5 17.6725 3.5 15.6501 3.5 14C3.5 12.3499 3.5 10.3275 3.5 8.49964Z"

/** Box while held: every edge pinched toward the center. */
const PRESSED_PATH =
  "M3.76792 8.316C3.29262 5.68859 5.68858 3.29262 8.316 3.76792C10.2859 4.12429 12.3921 4.41667 14 4.41667C15.6079 4.41667 17.7141 4.12429 19.684 3.76792C22.3114 3.29262 24.7074 5.68858 24.2321 8.316C23.8757 10.2859 23.5833 12.3921 23.5833 14C23.5833 15.6079 23.8757 17.7141 24.2321 19.684C24.7074 22.3114 22.3114 24.7074 19.684 24.2321C17.7141 23.8757 15.6079 23.5833 14 23.5833C12.3921 23.5833 10.2859 23.8757 8.316 24.2321C5.68859 24.7074 3.29262 22.3114 3.76792 19.684C4.12429 17.7141 4.41667 15.6079 4.41667 14C4.41667 12.3921 4.12429 10.2859 3.76792 8.316Z"

const CHECK_PATH = "M9.5 14.5l3 3 6-7"
const DASH_PATH = "M10 14h8"

const NUMBER = /-?\d*\.?\d+/g
const restNumbers = REST_PATH.match(NUMBER)!.map(Number)
const pressedNumbers = PRESSED_PATH.match(NUMBER)!.map(Number)
const pathParts = REST_PATH.split(NUMBER)

/**
 * Blend the two box shapes. 0 is at rest, 1 is fully pinched, and values below
 * 0 bulge the box outward, which the release spring uses for its wobble.
 */
function boxPath(squeeze: number) {
  return pathParts.reduce((path, part, index) => {
    if (index === restNumbers.length) return path + part
    const value = restNumbers[index] + (pressedNumbers[index] - restNumbers[index]) * squeeze
    return path + part + value.toFixed(3)
  }, "")
}

const spring = { type: "spring", stiffness: 600, damping: 10, mass: 1 } as const
const pinch = { duration: 0.15, ease: [0.16, 1, 0.3, 1] } as const
const sizes = { sm: "size-5", default: "size-6", lg: "size-7" } as const
type CheckboxSize = keyof typeof sizes

type MarkProps = {
  checked: boolean
  indeterminate?: boolean
  disabled?: boolean
  size?: CheckboxSize
  indicatorClassName?: string
}

// Menu items and form fields share the graphic while their primitives own selection and focus.
function CheckboxMark({ checked, indeterminate, disabled, size = "default", indicatorClassName }: MarkProps) {
  const svg = useRef<SVGSVGElement>(null)
  const squeeze = useMotionValue(0)
  const outline = useTransform(squeeze, boxPath)
  const reduce = useReducedMotion()
  const state = indeterminate ? "mixed" : checked ? "checked" : "empty"
  const previous = useRef(state)

  useEffect(() => {
    const control = svg.current?.closest<HTMLElement>('[role="checkbox"], [role="menuitemcheckbox"]')
    if (!control || disabled || reduce) return
    let held = false
    function press() {
      if (held) return
      held = true
      animate(squeeze, 1, pinch)
    }
    function release() {
      if (!held) return
      held = false
      animate(squeeze, 0, spring)
    }
    const down = (event: PointerEvent) => { if (event.button === 0) press() }
    const keyDown = (event: KeyboardEvent) => { if (event.key === " " && !event.repeat) press() }
    const keyUp = (event: KeyboardEvent) => { if (event.key === " ") release() }
    // A native button's labels include both wrapping labels and labels linked with htmlFor.
    const targets: HTMLElement[] = [control, ...Array.from(control instanceof HTMLButtonElement ? control.labels : [])]
    for (const target of targets) {
      target.addEventListener("pointerdown", down)
      target.addEventListener("pointerup", release)
      target.addEventListener("pointerleave", release)
      target.addEventListener("pointercancel", release)
    }
    control.addEventListener("keydown", keyDown)
    control.addEventListener("keyup", keyUp)
    control.addEventListener("blur", release)
    return () => {
      for (const target of targets) {
        target.removeEventListener("pointerdown", down)
        target.removeEventListener("pointerup", release)
        target.removeEventListener("pointerleave", release)
        target.removeEventListener("pointercancel", release)
      }
      control.removeEventListener("keydown", keyDown)
      control.removeEventListener("keyup", keyUp)
      control.removeEventListener("blur", release)
      squeeze.jump(0)
    }
  }, [disabled, reduce, squeeze])

  useEffect(() => {
    if (state === previous.current) return
    previous.current = state
    if (reduce || disabled) return
    squeeze.jump(1)
    animate(squeeze, 0, spring)
  }, [state, disabled, reduce, squeeze])

  return (
    <svg ref={svg} viewBox="0 0 28 28" fill="none" aria-hidden="true" className={cn("pointer-events-none overflow-visible", sizes[size])}>
      <motion.path d={outline} strokeWidth={1.25} className={cn(
        "transition-colors duration-300 motion-reduce:transition-none",
        state === "empty"
          ? "fill-background stroke-muted-foreground/45 group-hover/checkbox:stroke-muted-foreground/80 dark:fill-input/20"
          : "fill-primary stroke-primary",
      )} />
      <path d={indeterminate ? DASH_PATH : CHECK_PATH} pathLength={1} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round"
        className={cn(
          "stroke-primary-foreground [stroke-dasharray:1] transition-[stroke-dashoffset,opacity] ease-out motion-reduce:transition-none",
          state === "empty" ? "opacity-0 [stroke-dashoffset:1] duration-[140ms]" : "opacity-100 [stroke-dashoffset:0] delay-150 duration-[220ms]",
          indicatorClassName,
        )} />
    </svg>
  )
}

type CheckboxProps = CheckboxPrimitive.Root.Props & { size?: CheckboxSize; indicatorClassName?: string }

function Checkbox({ className, size, indicatorClassName, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      nativeButton
      render={<button type="button" />}
      data-slot="checkbox"
      className={cn(
        "group/checkbox peer relative inline-flex shrink-0 cursor-pointer items-center justify-center align-middle rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary/50 data-disabled:cursor-not-allowed data-disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive/30",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator keepMounted data-slot="checkbox-indicator" render={(indicatorProps, state) => (
        <span {...indicatorProps} className="pointer-events-none inline-flex">
          <CheckboxMark checked={state.checked} indeterminate={state.indeterminate} disabled={state.disabled || state.readOnly}
            size={size} indicatorClassName={indicatorClassName} />
        </span>
      )} />
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox, CheckboxMark }
export type { CheckboxProps, CheckboxSize }
