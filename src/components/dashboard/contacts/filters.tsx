"use client"

import { useId, useState, type FormEvent } from "react"
import type { FunctionReturnType } from "convex/server"
import type { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import type { Filters } from "../../../../convex/contacts/lib"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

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
const inputClass = "h-9 rounded-lg border-edge bg-card"

function FilterSelect({
  name,
  label,
  options,
}: {
  name: string
  label: string
  options: Record<string, string>
}) {
  const labelId = useId()
  const items = [
    { value: null, label: "Any" },
    ...Object.entries(options).map(([value, text]) => ({ value, label: text })),
  ]
  return (
    <div className="grid min-w-0 gap-1.5 text-sm">
      <span id={labelId} className="text-muted-foreground">{label}</span>
      <Select<string | null> name={name} items={items} defaultValue={null}>
        <SelectTrigger
          aria-labelledby={labelId}
          className="h-9! w-full min-w-0 cursor-pointer rounded-lg border-edge bg-card px-3 text-sm hover:bg-muted/40 data-popup-open:bg-muted/40 data-placeholder:text-foreground"
        >
          <SelectValue className="truncate" />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false} className="rounded-xl p-1">
          {items.map((item) => (
            <SelectItem
              key={item.value ?? ""}
              value={item.value}
              className="cursor-pointer rounded-lg py-2 text-sm"
            >
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** The filters the toolbar doesn't show inline. The toolbar's More filters button shows and hides it; it stays mounted so drafts survive. */
export function ContactFilters({
  id,
  open,
  options,
  customFieldsEnabled,
  onApply,
  onClear,
}: {
  id: string
  open: boolean
  options: ContactOptions | undefined
  customFieldsEnabled: boolean
  onApply: (filters: Filters) => void
  onClear: () => void
}) {
  const customFields = customFieldsEnabled ? (options?.customFields ?? []) : []
  // The selects don't follow a native form reset, so Clear filters remounts the fields.
  const [resetKey, setResetKey] = useState(0)

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const read = (name: string) => String(form.get(name) ?? "").trim()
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
      segmentId: segment?.id,
      consent: (read("consent") || undefined) as Filters["consent"],
      preferredService: read("service") || undefined,
      source: (read("source") || undefined) as Filters["source"],
      whatsapp: (read("whatsapp") || undefined) as Filters["whatsapp"],
      sms: (read("sms") || undefined) as Filters["sms"],
      lifecycleStage: (read("lifecycle") || undefined) as Filters["lifecycleStage"],
      ownerUserId: owner === "unassigned" ? null : owner || undefined,
      customFields: Object.keys(values).length ? values : undefined,
    }
    onApply(result)
  }

  return (
    <form
      id={id}
      aria-label="More filters"
      hidden={!open}
      className="grid gap-4 rounded-xl border border-edge bg-card p-4"
      onSubmit={apply}
      onReset={() => {
        setResetKey((key) => key + 1)
        onClear()
      }}
    >
      <div key={resetKey} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          <Input name="service" placeholder="Any" className={inputClass} />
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
                className={inputClass}
                type={field.type === "number" || field.type === "date" ? field.type : "text"}
                step={field.type === "number" ? "any" : undefined}
              />
            </label>
          )
        })}
      </div>
      <div className="-mx-4 -mb-4 flex flex-wrap justify-end gap-2 rounded-b-xl border-t border-edge bg-muted/30 px-4 py-3">
        <Button size="md" type="reset" variant="outline">
          Clear filters
        </Button>
        <Button size="md" type="submit">Apply filters</Button>
      </div>
    </form>
  )
}
