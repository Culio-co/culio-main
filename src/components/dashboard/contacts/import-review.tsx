"use client"

import { selectClassName } from "@/components/dashboard/kit"
import { cn } from "@/lib/utils"
import { Checkbox } from "@/components/ui/checkbox"
import type { FunctionReturnType } from "convex/server"
import type { api } from "../../../../convex/_generated/api"
import { fields, type DateFormat } from "../../../../convex/imports/fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StatusBadge, TagPicker } from "@/components/dashboard/kit"
import type { Id } from "../../../../convex/_generated/dataModel"

export type ImportJob = NonNullable<FunctionReturnType<typeof api.imports.queries.get>>
export type Configuration = FunctionReturnType<typeof api.imports.queries.configuration>
export const selectClass = cn(selectClassName, "h-9 min-w-0")

export function Mapping({
  job,
  mapping,
  format,
  configuration,
  onMapping,
  onFormat,
}: {
  job: ImportJob
  mapping: ImportJob["mapping"]
  format: DateFormat
  configuration: Configuration | undefined
  onMapping: (mapping: ImportJob["mapping"]) => void
  onFormat: (format: DateFormat) => void
}) {
  const choices = [
    ...fields,
    ...(configuration?.customFields.map((field) => ["custom." + field.key, field.label] as const) ?? []),
  ]
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Match the columns to contact fields. Phone is required.
      </p>
      <label className="grid w-fit gap-1 text-sm">
        Date format
        <select
          className={selectClass}
          value={format}
          onChange={(event) => onFormat(event.target.value as DateFormat)}
        >
          <option value="iso">YYYY-MM-DD</option>
          <option value="dmy">DD/MM/YYYY</option>
          <option value="mdy">MM/DD/YYYY</option>
        </select>
      </label>
      <div className="min-w-0 overflow-x-auto md:border">
        <table role="table" data-responsive-table className="w-full text-left text-sm">
          <thead role="rowgroup" className="bg-muted/50">
            <tr role="row">
              <th role="columnheader" className="p-3" scope="col">
                CSV column
              </th>
              <th role="columnheader" className="p-3" scope="col">
                Contact field
              </th>
              <th role="columnheader" className="p-3" scope="col">
                Sample values
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="md:divide-y">
            {job.headers.map((header, column) => {
              const current = mapping.find((item) => item.column === column)?.field ?? ""
              return (
                <tr key={column} role="row">
                  <th role="rowheader" data-card-title className="px-3 py-2 font-medium" scope="row">
                    {header}
                  </th>
                  <td role="cell" data-label="Contact field" data-card-wide className="px-3 py-2">
                    <select
                      aria-label={`Map ${header} (column ${column + 1})`}
                      className={selectClass + " max-w-full"}
                      value={current}
                      onChange={(event) => {
                        const next = mapping.filter((item) => item.column !== column)
                        onMapping(
                          event.target.value ? [...next, { column, field: event.target.value }] : next,
                        )
                      }}
                    >
                      <option value="">Ignore</option>
                      {choices.map(([key, label]) => (
                        <option
                          value={key}
                          key={key}
                          disabled={key !== current && mapping.some((item) => item.field === key)}
                        >
                          {label}
                          {key === "phone" ? " (required)" : ""}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td role="cell" data-label="Sample values" data-card-wide className="max-w-64 px-3 py-2 text-muted-foreground">
                    <ul className="grid gap-0.5">
                      {job.sampleRows.map((row, index) => (
                        <li key={index} className="md:truncate" title={row[column]}>
                          {row[column] || "—"}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ReviewCounts({ job, noConsent }: { job: ImportJob; noConsent: number }) {
  const rows = [
    ["Rows in file", job.counts.total],
    ["Valid rows", job.counts.valid],
    ["Invalid rows", job.counts.invalid],
    ["Duplicates in file", job.counts.duplicatesInFile],
    ["Already in workspace", job.counts.duplicatesExisting],
    ["Without consent", noConsent],
    ["Already opted out", job.counts.optedOut],
  ] as const
  return (
    <dl className="grid gap-2 rounded-lg border bg-background p-3 sm:grid-cols-2">
      {rows.map(([label, count]) => (
        <div className="flex justify-between gap-2 px-2 py-1 text-sm" key={label}>
          <dt>{label}</dt>
          <dd className="font-medium tabular-nums">{count.toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  )
}

export function TagChoices({
  configuration,
  ids,
  onIds,
  names,
  onNames,
  useDefault,
  onDefault,
  defaultTag,
}: {
  configuration: Configuration | undefined
  ids: Id<"tags">[]
  onIds: (ids: Id<"tags">[]) => void
  names: string
  onNames: (names: string) => void
  useDefault: boolean
  onDefault: (checked: boolean) => void
  defaultTag: string
}) {
  const tags = configuration?.tags ?? []
  const choices = tags.filter((tag) => !ids.includes(tag.value))
  return (
    <div className="grid gap-4">
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={useDefault}
          onCheckedChange={onDefault}
        />{" "}
        Apply default tag <StatusBadge status={defaultTag} />
      </label>
      {!!choices.length && (
        <TagPicker
          label="Add existing tag"
          value=""
          options={choices}
          onChange={(value) => {
            const tag = choices.find((item) => item.value === value)
            if (tag) onIds([...ids, tag.value])
          }}
        />
      )}
      {!!ids.length && (
        <div className="flex flex-wrap gap-2">
          {tags
            .filter((tag) => ids.includes(tag.value))
            .map((tag) => (
              <Button
                key={tag.value}
                size="sm"
                variant="outline"
                onClick={() => onIds(ids.filter((id) => id !== tag.value))}
              >
                {tag.label} <span aria-hidden>×</span>
                <span className="sr-only">Remove</span>
              </Button>
            ))}
        </div>
      )}
      <label className="grid gap-1.5 text-sm">
        New tags
        <Input
          placeholder="Returning customer, Newsletter"
          value={names}
          onChange={(event) => onNames(event.target.value)}
        />
      </label>
      <p className="text-sm text-muted-foreground">
        Separate new tags with commas. Tags mapped from the CSV are applied per row.
      </p>
    </div>
  )
}
