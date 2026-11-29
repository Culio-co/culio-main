"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { IconCalendar } from "@tabler/icons-react"
import { useId, useRef, useState, type FormEvent } from "react"
import { diffDays, isDayKey } from "../../../../convex/lib/time"

const dateOptions = [
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "custom", label: "Custom range" },
] as const

type Period = (typeof dateOptions)[number]["value"]
type DateRange = { from: string; to: string }
export type HomeDateFilter = Exclude<Period, "custom"> | DateRange

export function HomeDateToolbar({ filter, range, today, showComparison, onChange }: {
  filter: HomeDateFilter
  range: DateRange
  today: string
  showComparison: boolean
  onChange: (filter: HomeDateFilter) => void
}) {
  const period = typeof filter === "string" ? filter : "custom"
  const comparisonId = useId()
  const dateTrigger = useRef<HTMLButtonElement>(null)

  function resetDates() {
    onChange("7")
    dateTrigger.current?.focus()
  }

  return (
    <div role="group" aria-label="Dashboard date filters" className="@container">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-col items-start gap-1.5 rounded-xl @min-[23rem]:flex-row @min-[23rem]:items-stretch @min-[23rem]:gap-0 @min-[23rem]:border @min-[23rem]:bg-card">
          <Select<Period> items={dateOptions} value={period} onValueChange={value => {
            if (value) onChange(value === "custom" ? range : value)
          }}>
            <SelectTrigger
              ref={dateTrigger}
              aria-label="Date range"
              aria-describedby={showComparison ? comparisonId : undefined}
              className="cursor-pointer gap-2 rounded-xl border-border bg-card px-2.5 text-sm hover:bg-accent focus-visible:ring-inset data-open:bg-accent data-[size=default]:h-9 @min-[23rem]:border-0 @min-[23rem]:bg-transparent @min-[23rem]:has-[+p]:rounded-r-none dark:bg-card dark:hover:bg-accent"
            >
              <IconCalendar className="size-4.5 text-muted-foreground" aria-hidden />
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false} className="rounded-xl p-1 motion-reduce:animate-none">
              {dateOptions.map(({ value, label }) => (
                <SelectItem key={value} value={value} className="cursor-pointer rounded-lg py-2 text-sm">{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {showComparison && (
            <p id={comparisonId} className="flex flex-wrap items-center gap-x-1 px-1 text-xs text-muted-foreground @min-[23rem]:flex-nowrap @min-[23rem]:items-stretch @min-[23rem]:gap-0 @min-[23rem]:px-0 @min-[23rem]:text-sm">
              <span className="@min-[23rem]:flex @min-[23rem]:items-center @min-[23rem]:border-l @min-[23rem]:px-2.5">compared to</span>{" "}
              <span className="@min-[23rem]:flex @min-[23rem]:items-center @min-[23rem]:border-l @min-[23rem]:px-2.5">Previous period</span>
            </p>
          )}
        </div>
        {filter !== "7" && (
          <Button type="button" variant="outline" className="h-9 rounded-xl px-3" onClick={resetDates}>
            Reset dates
          </Button>
        )}
      </div>
      {period === "custom" && <CustomDateForm range={range} today={today} onApply={onChange} />}
    </div>
  )
}

function CustomDateForm({ range, today, onApply }: { range: DateRange; today: string; onApply: (range: DateRange) => void }) {
  const [draft, setDraft] = useState(range)
  const [error, setError] = useState("")
  const errorId = useId()

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { from, to } = draft
    if (!isDayKey(from) || !isDayKey(to) || from > to || to > today || diffDays(from, to) >= 90) {
      setError("Choose a date range of up to 90 days ending today or earlier.")
      return
    }
    setError("")
    onApply(draft)
  }

  return (
    <form className="mt-3 flex flex-wrap items-end gap-2.5" onSubmit={apply}>
      <label className="grid min-w-0 gap-1 text-sm">
        From
        <Input name="from" type="date" max={today} value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })}
          required className="h-9 rounded-lg bg-card focus-visible:bg-card"
          aria-invalid={!!error} aria-describedby={error ? errorId : undefined} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm">
        To
        <Input name="to" type="date" max={today} value={draft.to} onChange={event => setDraft({ ...draft, to: event.target.value })}
          required className="h-9 rounded-lg bg-card focus-visible:bg-card"
          aria-invalid={!!error} aria-describedby={error ? errorId : undefined} />
      </label>
      <Button type="submit" variant="outline" className="h-9 rounded-xl">Apply dates</Button>
      {error && <p id={errorId} role="alert" className="basis-full text-sm text-destructive">{error}</p>}
    </form>
  )
}
