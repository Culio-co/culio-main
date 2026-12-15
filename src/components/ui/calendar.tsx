"use client"

import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react"
import { animate, AnimatePresence, motion, useIsPresent, useMotionValue, useTransform, type Variants } from "motion/react"
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode, type Ref } from "react"

import { Button, primaryButtonSurface } from "@/components/ui/button"
import { RollingText } from "@/components/ui/rolling-text"
import { DURATION, EASE_OUT, ROLL_BLUR, ROLL_HANDOFF, SPRING_LAYOUT, SPRING_POP, SPRING_SWAP, useReducedMotionSafe } from "@/lib/motion"
import { cn } from "@/lib/utils"

/* ------------------------------------------------------------------------------------------------
 * Day keys. Every date here is a local calendar day written `YYYY-MM-DD`, the same day keys the
 * rest of the app stores, so they sort and compare as strings and never drift across time zones.
 * ----------------------------------------------------------------------------------------------*/

/** An inclusive range of day keys; `to` is unset while the range waits for its end. */
type DayRange = { from: string; to?: string }

const pad = (value: number) => String(value).padStart(2, "0")

/** The day key of a local date. */
function toDayKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** A day key as a local date at midnight. */
function fromDayKey(key: string) {
  const [year, month, day] = key.split("-").map(Number)
  return new Date(year, month - 1, day)
}

/** The first of the key's month, as a key. */
const monthOf = (key: string) => `${key.slice(0, 7)}-01`

/** The day `amount` days away. */
function shiftDays(key: string, amount: number) {
  const date = fromDayKey(key)
  return toDayKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount))
}

/** The day `amount` months away, keeping the day of the month where that month allows it. */
function shiftMonths(key: string, amount: number) {
  const date = fromDayKey(key)
  const last = new Date(date.getFullYear(), date.getMonth() + amount + 1, 0).getDate()
  return toDayKey(new Date(date.getFullYear(), date.getMonth() + amount, Math.min(date.getDate(), last)))
}

const subscribeDay = (onChange: () => void) => {
  const timer = window.setInterval(onChange, 60_000)
  return () => window.clearInterval(timer)
}

/** The visitor's local day, or `null` while the page hydrates (the server's day can differ). */
function useLocalToday() {
  return useSyncExternalStore(subscribeDay, () => toDayKey(new Date()), () => null)
}

type MonthLayout = { weeks: (string | null)[][]; offset: number }

function layoutMonth(month: string, weekStartsOn: number): MonthLayout {
  const first = fromDayKey(month)
  const offset = (first.getDay() - weekStartsOn + 7) % 7
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const weeks = Array.from({ length: Math.ceil((offset + days) / 7) }, (_, row) =>
    Array.from({ length: 7 }, (_, col) => {
      const day = row * 7 + col - offset + 1
      return day >= 1 && day <= days ? `${month.slice(0, 8)}${pad(day)}` : null
    })
  )
  return { weeks, offset }
}

/** Row and column of a day in the month, or `null` when it falls outside it. */
function cellOf(layout: MonthLayout, month: string, key: string | null) {
  if (!key || monthOf(key) !== month) return null
  const index = layout.offset + Number(key.slice(8)) - 1
  return { row: Math.floor(index / 7), col: index % 7 }
}

/* ------------------------------------------------------------------------------------------------
 * Geometry and motion
 * ----------------------------------------------------------------------------------------------*/

/** Pixel geometry of the day grid; the app scales its root font size, so it follows the rem. */
type Geometry = { cell: number; row: number }

const subscribeResize = (onChange: () => void) => {
  window.addEventListener("resize", onChange)
  return () => window.removeEventListener("resize", onChange)
}
const getRem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

/** A `size-9` day cell, and the row pitch: that cell plus the `gap-y-1` between rows. */
function useGeometry(): Geometry {
  const rem = useSyncExternalStore(subscribeResize, getRem, () => 16)
  return useMemo(() => ({ cell: rem * 2.25, row: rem * 2.5 }), [rem])
}

/** How far a month travels while it slides in or out, in pixels. */
const MONTH_SLIDE = 24

const gridHeight = ({ cell, row }: Geometry, rows: number) => rows * row - (row - cell)

type Travel = { direction: number; reduce: boolean }

const monthVariants: Variants = {
  enter: ({ direction, reduce }: Travel) => (reduce ? { opacity: 0 } : { opacity: 0, x: direction * MONTH_SLIDE, filter: ROLL_BLUR }),
  center: ({ reduce }: Travel) => ({
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    // The old month leaves on `DURATION.fast`; wait for it so the two never overlap.
    transition: reduce ? { duration: DURATION.fast, delay: DURATION.fast } : { ...SPRING_SWAP, delay: ROLL_HANDOFF },
  }),
  exit: ({ direction, reduce }: Travel) =>
    reduce
      ? { opacity: 0, transition: { duration: DURATION.fast } }
      : { opacity: 0, x: direction * -MONTH_SLIDE, filter: ROLL_BLUR, transition: { duration: DURATION.fast, ease: EASE_OUT } },
}

/* ------------------------------------------------------------------------------------------------
 * Calendar
 * ----------------------------------------------------------------------------------------------*/

type Selection = { from: string; to: string | null }

type CalendarBaseProps = {
  /** Any day in the month on show. Pass with `onMonthChange` to control it. */
  month?: string
  /** Any day in the month shown first. Defaults to the selected day's month, then today's. */
  defaultMonth?: string
  /** Called with the first of the month whenever the shown month changes. */
  onMonthChange?: (month: string) => void
  /** Earliest selectable day. Months before it can't be shown. */
  min?: string
  /** Latest selectable day. Months after it can't be shown. */
  max?: string
  /** Return `true` for days that can't be picked. */
  isDateDisabled?: (day: string) => boolean
  /** Today's day key, such as today in the business's time zone. Defaults to the visitor's local day. */
  today?: string
  /** First column of the week: 0 is Sunday, 1 is Monday. */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
  /** BCP 47 locale for month, weekday and day names. */
  locale?: string
  /** Focus the active day when the calendar mounts. */
  autoFocus?: boolean
  /** Disable every day and the month buttons. */
  disabled?: boolean
  "aria-label"?: string
  ref?: Ref<HTMLDivElement>
  className?: string
}

type CalendarSingleProps = CalendarBaseProps & {
  mode?: "single"
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
}

type CalendarRangeProps = CalendarBaseProps & {
  /** Pick a start day, then an end day. */
  mode: "range"
  value?: DayRange | null
  defaultValue?: DayRange | null
  onValueChange?: (value: DayRange | null) => void
}

type CalendarProps = CalendarSingleProps | CalendarRangeProps

function toSelection(value: string | DayRange | null | undefined): Selection | null {
  if (!value) return null
  if (typeof value === "string") return { from: value, to: value }
  return { from: value.from, to: value.to ?? null }
}

/**
 * A month calendar whose selected day glides between days on a spring, with a range band that
 * grows across weeks and a title that rolls as months slide by.
 */
function Calendar(props: CalendarProps) {
  const {
    month: monthProp,
    defaultMonth,
    onMonthChange,
    min,
    max,
    isDateDisabled,
    today: todayProp,
    weekStartsOn = 0,
    locale = "en-US",
    autoFocus = false,
    disabled = false,
    ref,
    className,
  } = props
  const range = props.mode === "range"
  const reduce = useReducedMotionSafe()
  const geometry = useGeometry()
  const localToday = useLocalToday()
  const todayKey = todayProp ?? localToday
  const titleId = useId()
  const rootRef = useRef<HTMLDivElement | null>(null)

  const controlled = props.value !== undefined
  const [internal, setInternal] = useState(() => toSelection(props.defaultValue))
  const selection = controlled ? toSelection(props.value) : internal

  const clampKey = (key: string) => (min && key < min ? min : max && key > max ? max : key)

  const [monthState, setMonthState] = useState(() => {
    const seed = defaultMonth ?? selection?.to ?? selection?.from
    return seed ? monthOf(seed) : null
  })
  const month = monthProp ? monthOf(monthProp) : (monthState ?? (todayKey ? monthOf(clampKey(todayKey)) : null))

  // Remember which way the month last moved, so the grid and title travel that way.
  const [travel, setTravel] = useState({ month, direction: 1 })
  if (travel.month !== month) setTravel({ month, direction: travel.month && month && month < travel.month ? -1 : 1 })
  const direction = travel.direction

  const layout = month ? layoutMonth(month, weekStartsOn) : null

  const [preview, setPreview] = useState<string | null>(null)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const pendingFocus = useRef(autoFocus)

  const unavailable = (key: string) =>
    disabled || Boolean(min && key < min) || Boolean(max && key > max) || Boolean(isDateDisabled?.(key))

  const inMonth = (key: string | null | undefined): key is string => Boolean(key && month && monthOf(key) === month)
  const activeKey = !layout
    ? null
    : inMonth(focusKey)
      ? focusKey
      : inMonth(selection?.to)
        ? selection.to
        : inMonth(selection?.from)
          ? selection.from
          : inMonth(todayKey)
            ? todayKey
            : (layout.weeks.flat().find((key) => key && !unavailable(key)) ?? month)

  // Move focus to the active day after keyboard navigation, or on mount with `autoFocus`.
  useEffect(() => {
    if (!pendingFocus.current || !activeKey) return
    pendingFocus.current = false
    rootRef.current?.querySelector<HTMLElement>(`[data-slot="calendar-day"][data-date="${activeKey}"]`)?.focus({ preventScroll: true })
  }, [activeKey])

  const formats = useMemo(
    () => ({
      title: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }),
      day: new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
      weekdayShort: new Intl.DateTimeFormat(locale, { weekday: "short" }),
      weekdayLong: new Intl.DateTimeFormat(locale, { weekday: "long" }),
    }),
    [locale]
  )

  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        // 1 January 2023 was a Sunday.
        const date = new Date(2023, 0, 1 + ((weekStartsOn + index) % 7))
        return { short: formats.weekdayShort.format(date).slice(0, 2), long: formats.weekdayLong.format(date) }
      }),
    [formats, weekStartsOn]
  )

  const goToMonth = (next: string) => {
    if (next === month) return
    if (!monthProp) setMonthState(next)
    onMonthChange?.(next)
  }

  const previousMonth = month ? shiftMonths(month, -1) : null
  const nextMonth = month ? shiftMonths(month, 1) : null
  const canPrevious = Boolean(!disabled && previousMonth && (!min || previousMonth >= monthOf(min)))
  const canNext = Boolean(!disabled && nextMonth && (!max || nextMonth <= monthOf(max)))

  const commit = (next: Selection | null) => {
    if (!controlled) setInternal(next)
    if (props.mode === "range") props.onValueChange?.(next ? { from: next.from, to: next.to ?? undefined } : null)
    else props.onValueChange?.(next ? next.from : null)
  }

  const select = (key: string) => {
    if (unavailable(key)) return
    setFocusKey(key)
    if (!range) {
      commit({ from: key, to: key })
      return
    }
    setPreview(null)
    if (!selection || selection.to) commit({ from: key, to: null })
    else commit(key < selection.from ? { from: key, to: selection.from } : { from: selection.from, to: key })
  }

  // While a range waits for its end, the band follows the pointer or focus.
  const waitingForEnd = range && selection !== null && selection.to === null
  const hover = (key: string) => {
    if (waitingForEnd && !unavailable(key)) setPreview(key)
  }

  const onDayKeyDown = (event: KeyboardEvent<HTMLButtonElement>, key: string) => {
    const column = (fromDayKey(key).getDay() - weekStartsOn + 7) % 7
    const steps: Record<string, () => string> = {
      ArrowLeft: () => shiftDays(key, -1),
      ArrowRight: () => shiftDays(key, 1),
      ArrowUp: () => shiftDays(key, -7),
      ArrowDown: () => shiftDays(key, 7),
      Home: () => shiftDays(key, -column),
      End: () => shiftDays(key, 6 - column),
      PageUp: () => shiftMonths(key, event.shiftKey ? -12 : -1),
      PageDown: () => shiftMonths(key, event.shiftKey ? 12 : 1),
    }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    const next = clampKey(step())
    if (next === key) return
    pendingFocus.current = true
    setFocusKey(next)
    goToMonth(monthOf(next))
  }

  // The band shows the chosen range, or the range the pointer would make.
  const band =
    range && selection
      ? selection.to
        ? { from: selection.from, to: selection.to }
        : preview
          ? preview < selection.from
            ? { from: preview, to: selection.from }
            : { from: selection.from, to: preview }
          : null
      : null

  const custom: Travel = { direction, reduce }

  return (
    <div
      ref={(node) => {
        rootRef.current = node
        if (typeof ref === "function") return ref(node)
        if (ref) ref.current = node
      }}
      data-slot="calendar"
      data-mode={range ? "range" : "single"}
      aria-label={props["aria-label"]}
      className={cn("w-fit text-foreground select-none", className)}
    >
      <div data-slot="calendar-header" className="mb-2 flex items-center justify-between gap-2 pl-2">
        <div id={titleId} data-slot="calendar-title" aria-live="polite" className="flex min-w-0 flex-1 text-sm font-medium">
          {month ? (
            // Full width, so a shorter month never clips the one rolling out.
            <RollingText direction={direction > 0 ? "up" : "down"} className="w-full">
              {formats.title.format(fromDayKey(month))}
            </RollingText>
          ) : (
            <span>&nbsp;</span>
          )}
        </div>
        <div className="flex items-center gap-0.5">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous month" disabled={!canPrevious}
            onClick={() => previousMonth && goToMonth(previousMonth)}>
            <IconChevronLeft aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Next month" disabled={!canNext}
            onClick={() => nextMonth && goToMonth(nextMonth)}>
            <IconChevronRight aria-hidden />
          </Button>
        </div>
      </div>

      <div
        role="grid"
        data-slot="calendar-grid"
        aria-labelledby={titleId}
        aria-multiselectable={range || undefined}
        aria-disabled={disabled || undefined}
        onPointerLeave={() => setPreview(null)}
        className="w-63"
      >
        <div role="row" className="grid grid-cols-7 pb-1">
          {weekdays.map((weekday) => (
            <div key={weekday.long} role="columnheader" className="flex h-8 items-center justify-center text-xs font-medium text-muted-foreground">
              <span aria-hidden>{weekday.short}</span>
              <span className="sr-only">{weekday.long}</span>
            </div>
          ))}
        </div>

        {/* Clips the sliding months at the surface edge, with room for focus rings. */}
        <div className="-mx-3 -my-2 overflow-hidden px-3 py-2">
          {month && layout ? (
            <motion.div
              initial={false}
              animate={{ height: gridHeight(geometry, layout.weeks.length) }}
              transition={reduce ? { duration: 0 } : SPRING_LAYOUT}
              className="relative"
            >
              <AnimatePresence initial={false} mode="popLayout" custom={custom}>
                <motion.div key={month} role="rowgroup" custom={custom} variants={monthVariants} initial="enter" animate="center" exit="exit">
                  <MonthGrid
                    month={month}
                    layout={layout}
                    geometry={geometry}
                    selection={selection}
                    band={band}
                    todayKey={todayKey}
                    activeKey={activeKey}
                    reduce={reduce}
                    unavailable={unavailable}
                    labelOf={(key) => formats.day.format(fromDayKey(key))}
                    onSelect={select}
                    onHover={hover}
                    onFocusDay={(key) => {
                      setFocusKey(key)
                      hover(key)
                    }}
                    onDayKeyDown={onDayKeyDown}
                  />
                </motion.div>
              </AnimatePresence>
            </motion.div>
          ) : (
            // The client fills in the month once it knows today's date: five rows of days.
            <div className="h-49" />
          )}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------------------------------
 * One month of days, with the band and thumbs that ride over it
 * ----------------------------------------------------------------------------------------------*/

type MonthGridProps = {
  month: string
  layout: MonthLayout
  geometry: Geometry
  selection: Selection | null
  band: { from: string; to: string } | null
  todayKey: string | null
  activeKey: string | null
  reduce: boolean
  unavailable: (key: string) => boolean
  labelOf: (key: string) => string
  onSelect: (key: string) => void
  onHover: (key: string) => void
  onFocusDay: (key: string) => void
  onDayKeyDown: (event: KeyboardEvent<HTMLButtonElement>, key: string) => void
}

function MonthGrid({
  month,
  layout,
  geometry,
  selection,
  band,
  todayKey,
  activeKey,
  reduce,
  unavailable,
  labelOf,
  onSelect,
  onHover,
  onFocusDay,
  onDayKeyDown,
}: MonthGridProps) {
  // A leaving month stays on screen for its exit; keep it out of reach meanwhile.
  const present = useIsPresent()
  const { cell: CELL, row: ROW } = geometry

  const from = selection?.from ?? null
  const to = selection?.to && selection.to !== selection.from ? selection.to : null
  const fromCell = cellOf(layout, month, from)
  const toCell = cellOf(layout, month, to)
  const selected = (key: string) => Boolean(selection && key >= selection.from && key <= (selection.to ?? selection.from))
  const inBand = (key: string) => Boolean(band && key >= band.from && key <= band.to)

  // One band piece per week the range crosses. New pieces grow out of the side nearest the start.
  const anchorRow = fromCell ? fromCell.row : from && from < month ? -1 : Number.POSITIVE_INFINITY
  const pieces =
    band && band.from !== band.to
      ? layout.weeks.flatMap((week, row) => {
          const cols = week.flatMap((key, col) => (key && inBand(key) ? [col] : []))
          if (cols.length === 0) return []
          const start = cols[0]
          const end = cols[cols.length - 1]
          return [{ row, x: start * CELL, width: (end - start + 1) * CELL, growsRight: row >= anchorRow }]
        })
      : []

  // The thumbs carry a copy of the numbers in the selected ink, shifted to line up with the grid
  // below, so a day changes colour exactly where a thumb covers it.
  const ink = (
    <div aria-hidden className="grid w-63 grid-cols-7 gap-y-1">
      {layout.weeks.flat().map((key, index) => (
        <span key={key ?? `blank-${index}`} className="relative flex size-9 items-center justify-center text-sm font-medium text-primary-foreground tabular-nums">
          {key ? Number(key.slice(8)) : null}
          {key && key === todayKey ? <TodayDot /> : null}
        </span>
      ))}
    </div>
  )

  return (
    <div inert={!present} aria-hidden={present ? undefined : true} className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <AnimatePresence initial={false}>
          {pieces.map((piece) => (
            <motion.div
              key={piece.row}
              data-slot="calendar-range"
              initial={{ opacity: 0, y: piece.row * ROW, x: piece.growsRight ? piece.x : piece.x + piece.width - CELL, width: CELL }}
              animate={{ opacity: 1, y: piece.row * ROW, x: piece.x, width: piece.width }}
              exit={{ opacity: 0, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
              transition={reduce ? { duration: 0 } : SPRING_LAYOUT}
              className="absolute top-0 left-0 h-9 rounded-full bg-primary/12"
            />
          ))}
        </AnimatePresence>
      </div>

      <div className="relative flex flex-col gap-y-1">
        {layout.weeks.map((week, row) => (
          <div key={row} role="row" className="grid grid-cols-7">
            {week.map((key, col) =>
              key ? (
                <div key={key} role="gridcell" aria-selected={selected(key)} className="flex size-9">
                  <button
                    type="button"
                    data-slot="calendar-day"
                    data-date={key}
                    data-today={key === todayKey || undefined}
                    data-selected={selected(key) || undefined}
                    data-in-range={inBand(key) || undefined}
                    tabIndex={key === activeKey ? 0 : -1}
                    aria-label={labelOf(key)}
                    aria-current={key === todayKey ? "date" : undefined}
                    aria-disabled={unavailable(key) || undefined}
                    onClick={() => onSelect(key)}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") onHover(key)
                    }}
                    onFocus={() => onFocusDay(key)}
                    onKeyDown={(event) => onDayKeyDown(event, key)}
                    className={cn(
                      "relative flex size-9 cursor-pointer items-center justify-center rounded-full text-sm tabular-nums outline-none transition-colors duration-200",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      inBand(key) ? "hover:bg-primary/10" : "hover:bg-muted",
                      "aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground aria-disabled:opacity-50 aria-disabled:hover:bg-transparent"
                    )}
                  >
                    {Number(key.slice(8))}
                    {key === todayKey ? <TodayDot /> : null}
                  </button>
                </div>
              ) : (
                <div key={`blank-${col}`} role="gridcell" className="size-9" />
              )
            )}
          </div>
        ))}
      </div>

      <AnimatePresence initial={false}>
        {fromCell ? <Thumb key="from" cell={fromCell} geometry={geometry} reduce={reduce}>{ink}</Thumb> : null}
        {toCell ? <Thumb key="to" cell={toCell} geometry={geometry} reduce={reduce}>{ink}</Thumb> : null}
      </AnimatePresence>
    </div>
  )
}

function TodayDot() {
  return <span aria-hidden data-slot="calendar-today" className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current" />
}

/** A filled circle that glides between days and shows the ink copy through itself. */
function Thumb({ cell, geometry, reduce, children }: {
  cell: { row: number; col: number }
  geometry: Geometry
  reduce: boolean
  children: ReactNode
}) {
  const targetX = cell.col * geometry.cell
  const targetY = cell.row * geometry.row
  const x = useMotionValue(targetX)
  const y = useMotionValue(targetY)
  const inkX = useTransform(x, (value) => -value)
  const inkY = useTransform(y, (value) => -value)

  useEffect(() => {
    if (reduce) {
      x.jump(targetX)
      y.jump(targetY)
      return
    }
    const glideX = animate(x, targetX, SPRING_LAYOUT)
    const glideY = animate(y, targetY, SPRING_LAYOUT)
    return () => {
      glideX.stop()
      glideY.stop()
    }
  }, [targetX, targetY, reduce, x, y])

  return (
    <motion.div
      aria-hidden
      data-slot="calendar-thumb"
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={
        reduce
          ? { opacity: 0, transition: { duration: DURATION.fast } }
          : { opacity: 0, scale: 0.6, transition: { duration: DURATION.fast, ease: EASE_OUT } }
      }
      transition={reduce ? { duration: DURATION.fast } : SPRING_POP}
      // Motion values drive the glide; they can only be bound through `style`.
      style={{ x, y }}
      className={cn(primaryButtonSurface, "pointer-events-none absolute top-0 left-0 size-9 overflow-hidden rounded-full border")}
    >
      <motion.div style={{ x: inkX, y: inkY }} className="absolute -top-px -left-px">
        {children}
      </motion.div>
    </motion.div>
  )
}

export { Calendar, fromDayKey, monthOf, shiftDays, shiftMonths, toDayKey, useLocalToday }
export type { CalendarProps, CalendarRangeProps, CalendarSingleProps, DayRange }
