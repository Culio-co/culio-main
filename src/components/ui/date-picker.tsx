"use client"

import { IconCalendar, IconCheck } from "@tabler/icons-react"
import { motion } from "motion/react"
import { useId, useMemo, useRef, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Calendar, fromDayKey, useLocalToday, type DayRange } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RollingText } from "@/components/ui/rolling-text"
import { SPRING_LAYOUT, useReducedMotionSafe } from "@/lib/motion"
import { cn } from "@/lib/utils"

/** A shortcut beside the calendar. A function receives today's day key, so relative presets stay current. */
type DatePickerPreset<Value> = {
  label: string
  value: Value | ((today: string) => Value)
}

type DatePickerBaseProps = {
  id?: string
  /** Shown while nothing is picked. */
  placeholder?: string
  /** Close once a day, a full range or a preset is picked. */
  closeOnSelect?: boolean
  onOpenChange?: (open: boolean) => void
  /** Earliest selectable day key. */
  min?: string
  /** Latest selectable day key. */
  max?: string
  /** Return `true` for days that can't be picked. */
  isDateDisabled?: (day: string) => boolean
  /** Today's day key, such as today in the business's time zone. Defaults to the visitor's local day. */
  today?: string
  /** First column of the week: 0 is Sunday, 1 is Monday. */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
  /** BCP 47 locale for the field text and the calendar. */
  locale?: string
  /** How the field writes dates. */
  formatOptions?: Intl.DateTimeFormatOptions
  disabled?: boolean
  /** Forms won't submit until a day is picked. */
  required?: boolean
  /** Offer a Clear button once something is picked. Defaults to `!required`. */
  clearable?: boolean
  side?: "top" | "bottom" | "left" | "right"
  align?: "start" | "center" | "end"
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean
  /** Classes for the field. */
  className?: string
  /** Classes for the popover. */
  contentClassName?: string
}

type DatePickerSingleProps = DatePickerBaseProps & {
  mode?: "single"
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
  presets?: DatePickerPreset<string>[]
  /** Submits the picked day key (`YYYY-MM-DD`) with a form under this name. */
  name?: string
}

type DatePickerRangeProps = DatePickerBaseProps & {
  mode: "range"
  value?: DayRange | null
  defaultValue?: DayRange | null
  onValueChange?: (value: DayRange | null) => void
  presets?: DatePickerPreset<DayRange>[]
  /** Submits the range's first and last day keys with a form under these names. */
  name?: { from: string; to: string }
}

type DatePickerProps = DatePickerSingleProps | DatePickerRangeProps

type Value = string | DayRange

const defaultFormat: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }

function resolve<V>(value: V | ((today: string) => V), today: string): V {
  return typeof value === "function" ? (value as (today: string) => V)(today) : value
}

function sameValue(a: Value, b: Value) {
  if (typeof a === "string" || typeof b === "string") return a === b
  return a.from === b.from && (a.to ?? a.from) === (b.to ?? b.from)
}

/** A field that opens a calendar in a popover, with optional presets and form inputs. */
function DatePicker(props: DatePickerProps) {
  const {
    id,
    placeholder = props.mode === "range" ? "Pick a date range" : "Pick a date",
    closeOnSelect = true,
    onOpenChange,
    min,
    max,
    isDateDisabled,
    today: todayProp,
    weekStartsOn = 0,
    locale = "en-US",
    formatOptions = defaultFormat,
    disabled = false,
    required = false,
    clearable = !required,
    side = "bottom",
    align = "start",
    className,
    contentClassName,
  } = props
  const range = props.mode === "range"
  const localToday = useLocalToday()
  const today = todayProp ?? localToday
  const calendarRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)

  const [open, setOpenState] = useState(false)
  // The month on show. Unset, the calendar opens on the picked day's month.
  const [month, setMonth] = useState<string | undefined>(undefined)
  const setOpen = (next: boolean) => {
    setOpenState(next)
    if (!next) setMonth(undefined)
    onOpenChange?.(next)
  }

  const controlled = props.value !== undefined
  const [internal, setInternal] = useState<Value | null>(props.defaultValue ?? null)
  const value = controlled ? (props.value ?? null) : internal

  const commit = (next: Value | null) => {
    if (!controlled) setInternal(next)
    if (props.mode === "range") props.onValueChange?.(next as DayRange | null)
    else props.onValueChange?.(next as string | null)
  }

  const format = useMemo(() => new Intl.DateTimeFormat(locale, formatOptions), [locale, formatOptions])
  const text = !value
    ? null
    : typeof value === "string"
      ? format.format(fromDayKey(value))
      : value.to
        ? format.formatRange(fromDayKey(value.from), fromDayKey(value.to))
        : `${format.format(fromDayKey(value.from))} – …`

  const presets = (props.presets ?? []) as DatePickerPreset<Value>[]

  const calendarProps = { min, max, isDateDisabled, today: todayProp, weekStartsOn, locale, month, onMonthChange: setMonth, ref: calendarRef }

  // Form values: one day key, or a range's first and last day (a range still waiting for its end is one day).
  const fields: { name: string; value: string }[] = !props.name
    ? []
    : typeof props.name === "string"
      ? [{ name: props.name, value: typeof value === "string" ? value : "" }]
      : [
          { name: props.name.from, value: value && typeof value !== "string" ? value.from : "" },
          { name: props.name.to, value: value && typeof value !== "string" ? (value.to ?? value.from) : "" },
        ]

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          ref={triggerRef}
          id={id}
          data-slot="date-picker-trigger"
          disabled={disabled}
          aria-label={props["aria-label"]}
          aria-labelledby={props["aria-labelledby"]}
          aria-describedby={props["aria-describedby"]}
          aria-invalid={props["aria-invalid"]}
          className={cn(
            "flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-none border border-input bg-transparent px-2.5 text-left text-sm font-normal text-foreground outline-none transition-colors",
            "hover:bg-muted/40 focus-visible:border-primary data-popup-open:border-primary",
            "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
            "aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20 dark:bg-input/30",
            className
          )}
        >
          <IconCalendar aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 overflow-hidden tabular-nums">
            {text ? <RollingText>{text}</RollingText> : <span className="block truncate text-muted-foreground">{placeholder}</span>}
          </span>
        </PopoverTrigger>

        <PopoverContent
          data-slot="date-picker-content"
          side={side}
          align={align}
          sideOffset={6}
          initialFocus={() => calendarRef.current?.querySelector<HTMLElement>('[data-slot="calendar-day"][tabindex="0"]') ?? true}
          className={cn("w-auto max-w-(--available-width) gap-0 rounded-xl p-3 text-sm", contentClassName)}
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            {presets.length > 0 && today ? (
              <Presets
                presets={presets}
                isSelected={(preset) => value !== null && sameValue(resolve(preset.value, today), value)}
                onPick={(preset) => {
                  const next = resolve(preset.value, today)
                  commit(next)
                  if (closeOnSelect) setOpen(false)
                  else setMonth(typeof next === "string" ? next : (next.to ?? next.from))
                }}
              />
            ) : null}

            {range ? (
              <Calendar
                {...calendarProps}
                mode="range"
                value={(value as DayRange | null) ?? null}
                onValueChange={(next) => {
                  commit(next)
                  if (closeOnSelect && next?.to) setOpen(false)
                }}
              />
            ) : (
              <Calendar
                {...calendarProps}
                mode="single"
                value={(value as string | null) ?? null}
                onValueChange={(next) => {
                  commit(next)
                  if (closeOnSelect && next) setOpen(false)
                }}
              />
            )}
          </div>

          {clearable && value ? (
            <div className="mt-3 flex items-center justify-end border-t border-edge pt-2.5">
              <Button type="button" size="sm" variant="ghost" onClick={() => {
                commit(null)
                setOpen(false)
              }}>
                Clear
              </Button>
            </div>
          ) : null}
        </PopoverContent>
      </Popover>

      {fields.map((field, index) =>
        required && index === 0 ? (
          // A visually hidden text input, not `type="hidden"`, so the browser can enforce `required`.
          <input
            key={field.name}
            name={field.name}
            value={field.value}
            onChange={() => {}}
            onFocus={() => triggerRef.current?.focus()}
            required
            tabIndex={-1}
            aria-hidden
            className="sr-only"
          />
        ) : (
          <input key={field.name} type="hidden" name={field.name} value={field.value} />
        )
      )}
    </>
  )
}

/** Preset rows; a highlight glides to the row under the pointer or focus. */
function Presets({ presets, isSelected, onPick }: {
  presets: DatePickerPreset<Value>[]
  isSelected: (preset: DatePickerPreset<Value>) => boolean
  onPick: (preset: DatePickerPreset<Value>) => void
}) {
  const highlightId = useId()
  const reduce = useReducedMotionSafe()
  const [hot, setHot] = useState<number | null>(null)
  const leave = (index: number) => setHot((current) => (current === index ? null : current))

  return (
    <div
      role="group"
      aria-label="Presets"
      data-slot="date-picker-presets"
      className="isolate flex flex-wrap gap-1 border-b border-edge pb-3 sm:w-36 sm:flex-col sm:flex-nowrap sm:border-r sm:border-b-0 sm:pr-3 sm:pb-0"
    >
      {presets.map((preset, index) => {
        const selected = isSelected(preset)
        return (
          <button
            key={preset.label}
            type="button"
            data-slot="date-picker-preset"
            aria-pressed={selected}
            onPointerEnter={() => setHot(index)}
            onPointerLeave={() => leave(index)}
            onFocus={() => setHot(index)}
            onBlur={() => leave(index)}
            onClick={() => onPick(preset)}
            className={cn(
              "relative flex min-h-8 cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-8 pl-2.5 text-left text-sm outline-none select-none sm:w-full",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              selected ? "font-medium text-foreground" : "text-muted-foreground"
            )}
          >
            {hot === index ? (
              <motion.span aria-hidden layoutId={reduce ? undefined : highlightId} transition={SPRING_LAYOUT} className="absolute inset-0 -z-10 rounded-lg bg-muted" />
            ) : null}
            <span className="truncate">{preset.label}</span>
            <span className="absolute right-2.5 flex items-center text-primary">
              <DrawnCheck visible={selected} />
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** A check that draws itself in for the selected preset. */
function DrawnCheck({ visible }: { visible: boolean }): ReactNode {
  const reduce = useReducedMotionSafe()
  if (reduce) return visible ? <IconCheck aria-hidden className="size-4" /> : null
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className="size-4 shrink-0">
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{ pathLength: visible ? 1 : 0, opacity: visible ? 1 : 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  )
}

export { DatePicker }
export type { DatePickerPreset, DatePickerProps, DatePickerRangeProps, DatePickerSingleProps }
