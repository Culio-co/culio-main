"use client"

import { useState, type FormEvent } from "react"
import type { FunctionReturnType } from "convex/server"
import type { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import type { Filters } from "../../../../convex/contacts/lib"
import { addDays, isDayKey, startOfDay } from "../../../../convex/lib/time"
import { selectClassName, TagPicker } from "@/components/dashboard/kit"
import { cn } from "@/lib/utils"
import { IconChevronDown, IconFilter } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export type ContactOptions = FunctionReturnType<typeof api.contacts.queries.filterOptions>

export const consentOptions = {
  unknown: "Unknown",
  granted: "Granted",
  service_only: "Service only",
  do_not_message: "Do not message",
} satisfies Record<Doc<"contacts">["consent"]["status"], string>

const lifecycleOptions = {
  new_lead: "New lead",
  lead: "Lead",
  customer: "Customer",
  vip: "VIP",
  at_risk: "At risk",
  inactive: "Inactive",
} satisfies Record<Doc<"contacts">["lifecycleStage"], string>

const sourceOptions = {
  manual: "Manual",
  import: "Import",
  qr: "QR code",
  whatsapp_link: "WhatsApp link",
  website: "Website",
  instagram: "Instagram",
  google_business: "Google Business",
  ads: "Ads",
  referral: "Referral",
  api: "API",
  inbound: "Inbound",
  sample: "Sample data",
} satisfies Record<Doc<"contacts">["source"], string>

const availability = { yes: "Available", no: "Unavailable", unknown: "Unknown" } as const
const selectClass = cn(selectClassName, "h-9 w-full")

function FilterSelect({
  name,
  label,
  options,
}: {
  name: string
  label: string
  options: Record<string, string>
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select name={name} className={selectClass}>
        <option value="">Any</option>
        {Object.entries(options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ContactFilters({
  options,
  timezone,
  customFieldsEnabled,
  onApply,
  onClear,
}: {
  options: ContactOptions | undefined
  timezone: string
  customFieldsEnabled: boolean
  onApply: (filters: Filters) => void
  onClear: () => void
}) {
  const [tags, setTags] = useState<NonNullable<Filters["tagIds"]>>([])
  const [error, setError] = useState("")
  const tagChoices = options?.tags ?? []
  const customFields = customFieldsEnabled ? (options?.customFields ?? []) : []

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const read = (name: string) => String(form.get(name) ?? "").trim()
    const from = read("from")
    const to = read("to")
    if (from && to && from > to) {
      setError("The end date must be on or after the start date.")
      return
    }
    const values: NonNullable<Filters["customFields"]> = {}
    for (const field of customFields) {
      const value = read("custom:" + field.key)
      if (!value) continue
      values[field.key] =
        field.type === "number" ? Number(value) : field.type === "boolean" ? value === "true" : value
    }
    const segment = options?.segments.find((item) => item.id === read("segment"))
    const owner = read("owner")
    const result = {
      tagIds: tags.length ? tags : undefined,
      segmentId: segment?.id,
      consent: (read("consent") || undefined) as Filters["consent"],
      from: isDayKey(from) ? startOfDay(from, timezone) : undefined,
      to: isDayKey(to) ? startOfDay(addDays(to, 1), timezone) - 1 : undefined,
      preferredService: read("service") || undefined,
      source: (read("source") || undefined) as Filters["source"],
      whatsapp: (read("whatsapp") || undefined) as Filters["whatsapp"],
      sms: (read("sms") || undefined) as Filters["sms"],
      lifecycleStage: (read("lifecycle") || undefined) as Filters["lifecycleStage"],
      ownerUserId: owner === "unassigned" ? null : owner || undefined,
      customFields: Object.keys(values).length ? values : undefined,
    }
    setError("")
    onApply(result)
  }

  return (
    <details className="group/filters">
      <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-edge bg-card px-2.5 text-sm font-medium shadow-xs hover:bg-muted/40 group-open/filters:border-primary/30 group-open/filters:bg-primary/5 group-open/filters:text-primary [&::-webkit-details-marker]:hidden">
        <IconFilter aria-hidden className="size-4" /> More filters
        <IconChevronDown aria-hidden className="size-3.5 transition-transform group-open/filters:rotate-180" />
      </summary>
      <form
        className="mt-2 grid gap-4 rounded-xl border border-edge bg-card p-4"
        onSubmit={apply}
        onReset={() => {
          setTags([])
          setError("")
          onClear()
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterSelect
            label="Segment"
            name="segment"
            options={Object.fromEntries(options?.segments.map((item) => [item.id, item.name]) ?? [])}
          />
          <FilterSelect label="Consent" name="consent" options={consentOptions} />
          <FilterSelect label="Lifecycle stage" name="lifecycle" options={lifecycleOptions} />
          <FilterSelect label="Source" name="source" options={sourceOptions} />
          <FilterSelect
            label="Owner"
            name="owner"
            options={{
              unassigned: "Unassigned",
              ...Object.fromEntries(options?.members.map((item) => [item.userId, item.name]) ?? []),
            }}
          />
          <FilterSelect label="WhatsApp" name="whatsapp" options={availability} />
          <FilterSelect label="SMS" name="sms" options={availability} />
          <label className="grid gap-1.5 text-sm">
            <span className="text-muted-foreground">Preferred service</span>
            <Input name="service" />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="text-muted-foreground">Last interaction from</span>
            <Input type="date" name="from" />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="text-muted-foreground">Last interaction through</span>
            <Input type="date" name="to" />
          </label>
          {customFields.map((field) => {
            const name = "custom:" + field.key
            if (field.type === "boolean")
              return (
                <FilterSelect
                  key={field._id}
                  name={name}
                  label={field.label}
                  options={{ true: "Yes", false: "No" }}
                />
              )
            if (field.type === "select")
              return (
                <FilterSelect
                  key={field._id}
                  name={name}
                  label={field.label}
                  options={Object.fromEntries(field.options?.map((value) => [value, value]) ?? [])}
                />
              )
            return (
              <label key={field._id} className="grid gap-1.5 text-sm">
                <span className="text-muted-foreground">{field.label}</span>
                <Input
                  name={name}
                  type={field.type === "number" || field.type === "date" ? field.type : "text"}
                  step={field.type === "number" ? "any" : undefined}
                />
              </label>
            )
          })}
        </div>
        {tagChoices.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <TagPicker
              label="Add tag filter"
              value=""
              options={tagChoices
                .filter((tag) => !tags.includes(tag._id))
                .map((tag) => ({ value: tag._id, label: tag.name }))}
              onChange={(value) => {
                const tag = tagChoices.find((item) => item._id === value)
                if (tag) setTags((current) => [...current, tag._id])
              }}
            />
            {tagChoices
              .filter((tag) => tags.includes(tag._id))
              .map((tag) => (
                <Button
                  key={tag._id}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-full border-primary/30 bg-primary/5 text-primary"
                  onClick={() => setTags((current) => current.filter((id) => id !== tag._id))}
                >
                  {tag.name}
                  <span aria-hidden> ×</span>
                  <span className="sr-only"> Remove tag filter</span>
                </Button>
              ))}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="-mx-4 -mb-4 flex flex-wrap justify-end gap-2 rounded-b-xl border-t border-edge bg-muted/30 px-4 py-3">
          <Button type="reset" variant="outline">
            Clear filters
          </Button>
          <Button type="submit">Apply filters</Button>
        </div>
      </form>
    </details>
  )
}
