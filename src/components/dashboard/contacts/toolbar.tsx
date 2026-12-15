"use client"

import { useState } from "react"
import { IconCalendar, IconChevronDown } from "@tabler/icons-react"
import type { Filters } from "../../../../convex/contacts/lib"
import { addDays, startOfDay } from "../../../../convex/lib/time"
import { Button } from "@/components/ui/button"
import { Calendar, type DayRange as DraftRange } from "@/components/ui/calendar"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { ContactOptions } from "./filters"

/** The card surface every outlined toolbar button shares; size stays the Button default. */
export const toolbarButtonClassName = "bg-card font-normal"

const presets = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "lastMonth", label: "Last month" },
  { value: "custom", label: "Custom range" },
] as const

type Preset = (typeof presets)[number]["value"]
type DayRange = { from: string; to: string }
/** The last-interaction date filter: a preset, or a custom range of day keys. */
export type DateFilter = { preset: Exclude<Preset, "custom"> } | { preset: "custom"; range: DayRange }

/** The inclusive day range a date filter covers, or undefined for all time. */
export function dateFilterRange(filter: DateFilter, today: string): DayRange | undefined {
  switch (filter.preset) {
    case "all":
      return undefined
    case "today":
      return { from: today, to: today }
    case "7":
      return { from: addDays(today, -6), to: today }
    case "30":
      return { from: addDays(today, -29), to: today }
    case "lastMonth": {
      const thisMonth = `${today.slice(0, 7)}-01`
      const end = addDays(thisMonth, -1)
      return { from: `${end.slice(0, 7)}-01`, to: end }
    }
    case "custom":
      return filter.range
  }
}

/** The contact list's `from`/`to` bounds for a date filter, in the business's time zone. */
export function dateFilterBounds(filter: DateFilter, today: string, timezone: string): Pick<Filters, "from" | "to"> {
  const range = dateFilterRange(filter, today)
  if (!range) return {}
  return { from: startOfDay(range.from, timezone), to: startOfDay(addDays(range.to, 1), timezone) - 1 }
}

function keyToDate(day: string) {
  const [year, month, date] = day.split("-").map(Number)
  return new Date(year, month - 1, date)
}

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit" })
const fullFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", year: "numeric" })

function formatRange({ from, to }: DayRange) {
  const start = keyToDate(from)
  const end = keyToDate(to)
  if (from === to) return fullFormat.format(end)
  const sameYear = start.getFullYear() === end.getFullYear()
  return `${(sameYear ? dayFormat : fullFormat).format(start)} – ${fullFormat.format(end)}`
}

/** A preset menu joined to the dates it covers; the dates open a calendar for a custom range. */
export function DateRangeFilter({ value, today, onChange }: { value: DateFilter; today: string; onChange: (filter: DateFilter) => void }) {
  const [open, setOpen] = useState(false)
  const range = dateFilterRange(value, today)
  const [draft, setDraft] = useState<DraftRange | null>(null)

  function openCalendar(next: boolean) {
    if (next) setDraft(range ?? null)
    setOpen(next)
  }

  function applyDraft() {
    if (!draft) return
    onChange({ preset: "custom", range: { from: draft.from, to: draft.to ?? draft.from } })
    setOpen(false)
  }

  return (
    <div role="group" aria-label="Last interaction date" className="flex h-9 min-w-0 items-stretch rounded-xl border border-edge bg-card">
      <Select<Preset> items={presets} value={value.preset} onValueChange={(preset) => {
        if (!preset) return
        if (preset === "custom") openCalendar(true)
        else onChange({ preset })
      }}>
        <SelectTrigger
          aria-label="Date range"
          className="h-full! cursor-pointer gap-2 rounded-l-xl border-0 px-3.5 text-sm hover:bg-muted/40 data-popup-open:bg-muted/40 dark:bg-transparent"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false} className="rounded-xl p-1">
          {presets.map(({ value: preset, label }) => (
            <SelectItem key={preset} value={preset} className="cursor-pointer rounded-lg py-2 text-sm">{label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Popover open={open} onOpenChange={openCalendar}>
        <PopoverTrigger
          aria-label={range ? `Last interaction ${formatRange(range)}. Choose dates` : "Choose dates"}
          className="flex min-w-0 cursor-pointer items-center gap-2 rounded-r-xl border-l border-edge px-3.5 text-sm text-muted-foreground hover:bg-muted/40 data-popup-open:bg-muted/40"
        >
          <IconCalendar aria-hidden className="size-4.5 shrink-0" />
          <span className="truncate tabular-nums">{range ? formatRange(range) : "Any date"}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto gap-0 rounded-xl p-0">
          <Calendar
            mode="range"
            aria-label="Last interaction dates"
            value={draft}
            onValueChange={setDraft}
            today={today}
            max={today}
            className="p-3"
          />
          <div className="flex items-center justify-between gap-2 border-t border-edge p-2.5">
            <span className="px-1 text-sm text-muted-foreground tabular-nums">
              {draft ? formatRange({ from: draft.from, to: draft.to ?? draft.from }) : "Pick a start date"}
            </span>
            <Button size="sm" variant="secondary" disabled={!draft} onClick={applyDraft}>Apply</Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}

/** A checklist of workspace tags; contacts must carry every tag checked. */
export function TagsFilter({ options, value, onChange }: {
  options: ContactOptions | undefined
  value: NonNullable<Filters["tagIds"]>
  onChange: (tagIds: NonNullable<Filters["tagIds"]>) => void
}) {
  const tags = options?.tags ?? []
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="md" variant="outline" className={cn(toolbarButtonClassName, value.length > 0 && "border-primary/30 text-primary")} />}>
        Tags
        {value.length > 0 && <span className="rounded-full bg-primary/10 px-1.5 text-xs tabular-nums">{value.length}</span>}
        <IconChevronDown aria-hidden className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-xl p-1">
        {tags.length === 0 ? (
          <p className="px-2 py-2 text-sm text-muted-foreground">{options ? "No tags yet" : "Loading tags…"}</p>
        ) : (
          tags.map((tag) => (
            <DropdownMenuCheckboxItem
              key={tag._id}
              checked={value.includes(tag._id)}
              onCheckedChange={(checked) => onChange(checked ? [...value, tag._id] : value.filter((id) => id !== tag._id))}
              className="rounded-lg text-sm"
            >
              <span className="truncate">{tag.name}</span>
            </DropdownMenuCheckboxItem>
          ))
        )}
        {value.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="rounded-lg text-sm" onClick={() => onChange([])}>Clear tags</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
