"use client"

import { Panel as KitPanel } from "@/components/dashboard/kit/presentation"
import { LineSkeleton, selectClassName } from "@/components/dashboard/kit"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { useState, type FormEvent, type ReactNode } from "react"
import { useMutation } from "convex/react"
import type { FunctionArgs, FunctionReturnType } from "convex/server"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { dayKey, startOfDay } from "../../../../convex/lib/time"
import {
  ConsentBadge,
  LifecycleBadge,
  RelativeTime,
  TagChip,
  TagPicker,
  useRunAction,
  useWorkspace,
} from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { consentOptions, type ContactOptions } from "./filters"

export type Profile = FunctionReturnType<typeof api.contacts.queries.get>
export type ProfileSettings = FunctionReturnType<typeof api.contacts.profile.settings>
type Contact = Doc<"contacts">
type Update = FunctionArgs<typeof api.contacts.mutations.update>
type SelectOptions = Record<string, string>
type Channel = "whatsapp" | "sms"
const lifecycle = {
  new_lead: "New lead",
  lead: "Lead",
  customer: "Customer",
  vip: "VIP",
  at_risk: "At risk",
  inactive: "Inactive",
} satisfies Record<Contact["lifecycleStage"], string>
const availability = { unknown: "Unknown", no: "Unavailable", yes: "Available" } satisfies Record<
  Contact["whatsapp"],
  string
>
const temperatures = { cold: "Cold", warm: "Warm", hot: "Hot" } satisfies Record<
  NonNullable<Contact["leadTemperature"]>,
  string
>
const channelNames = { whatsapp: "WhatsApp", sms: "SMS" } as const

export function Panel({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return <KitPanel title={title} actions={action}>{children}</KitPanel>
}

export function SelectField({
  name,
  label,
  choices,
  current,
  empty,
  required,
}: {
  name: string
  label: string
  choices: SelectOptions
  current?: string
  empty?: string
  required?: boolean
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select
        className={cn(selectClassName, "h-9 min-w-0")}
        name={name}
        defaultValue={current ?? ""}
        required={required}
      >
        {empty && <option value="">{empty}</option>}
        {current && !Object.hasOwn(choices, current) && (
          <option value={current}>Current selection</option>
        )}
        {Object.entries(choices).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Field({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="mb-0.5 text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{children ?? "—"}</dd>
    </div>
  )
}

const detailLabels = ["First name", "Last name", "Phone", "Email", "Lifecycle stage", "Lead temperature", "Owner", "Branch", "Preferred service", "Birthday", "Last visit"]

/** The overview tab before the contact loads: the same three cards and field labels, with bars for the values. */
export function ProfileDetailsSkeleton() {
  const { can } = useWorkspace()
  const edit = can("contacts.edit")
  return (
    <div aria-hidden className="grid gap-4">
      <Panel title="Contact details" action={edit && <Skeleton className="h-9 w-28 rounded-xl" />}>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {detailLabels.map((label, index) => (
            <Field key={label} label={label}>
              {label === "Lifecycle stage" ? <Skeleton className="h-5.5 w-16 rounded-md" /> : <LineSkeleton bar={index % 3 === 1 ? "w-16" : "w-24"} />}
            </Field>
          ))}
        </dl>
      </Panel>
      <Panel title="Consent and communication" action={edit && <Skeleton className="h-9 w-32 rounded-xl" />}>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Field label="Consent"><Skeleton className="h-5.5 w-16 rounded-md" /></Field>
          {Object.values(channelNames).map(name => (
            <Field key={name} label={name}>
              <LineSkeleton bar="w-16" />
              {edit && <Skeleton className="mt-1 h-6 w-28 rounded-lg" />}
            </Field>
          ))}
        </dl>
        {edit && <Skeleton className="h-9 w-44 rounded-xl" />}
      </Panel>
      <Panel title="Tags and segments">
        <div className="grid gap-2">
          <h3 className="text-sm font-medium">Tags</h3>
          <LineSkeleton className="text-sm" bar="w-16" />
        </div>
        <div className="grid gap-2 border-t pt-3">
          <h3 className="text-sm font-medium">Segments</h3>
          <LineSkeleton className="text-sm" bar="w-20" />
        </div>
      </Panel>
    </div>
  )
}

type OverviewProps = { profile: Profile; options?: ContactOptions; settings?: ProfileSettings }

export function ProfileDetails({ profile, options, settings }: OverviewProps) {
  const { can, business, entitlements } = useWorkspace()
  const [editing, setEditing] = useState(false)
  const contact = profile.contact
  const owner = options?.members.find((member) => member.userId === contact.ownerUserId)?.name
  const branch = settings?.branches.find((item) => item.id === contact.branchId)?.name
  const customFields = entitlements.features.custom_fields ? (options?.customFields ?? []) : []
  const canEdit = can("contacts.edit")

  return (
    <div className="grid gap-4">
      <Panel
        title="Contact details"
        action={
          canEdit &&
          !editing && (
            <Button size="md" variant="outline" onClick={() => setEditing(true)}>
              Edit details
            </Button>
          )
        }
      >
        {editing ? (
          <DetailsForm
            contact={contact}
            options={options}
            settings={settings}
            customFields={customFields}
            close={() => setEditing(false)}
          />
        ) : (
          <>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="First name">{contact.firstName}</Field>
              <Field label="Last name">{contact.lastName}</Field>
              <Field label="Phone">{contact.phone}</Field>
              <Field label="Email">{contact.email}</Field>
              <Field label="Lifecycle stage">
                <LifecycleBadge status={contact.lifecycleStage} />
              </Field>
              <Field label="Lead temperature">
                {contact.leadTemperature ? temperatures[contact.leadTemperature] : undefined}
              </Field>
              <Field label="Owner">
                {owner ?? (contact.ownerUserId ? "Inactive member" : "Unassigned")}
              </Field>
              <Field label="Branch">
                {branch ?? (contact.branchId ? "Archived branch" : undefined)}
              </Field>
              <Field label="Preferred service">{contact.preferredService}</Field>
              {contact.leadDate && <Field label="Requested date">{contact.leadDate}</Field>}
              {contact.leadBudget && <Field label="Budget">{contact.leadBudget}</Field>}
              <Field label="Birthday">{contact.birthday}</Field>
              <Field label="Last visit">
                {contact.lastVisitAt !== undefined
                  ? dayKey(contact.lastVisitAt, business.timezone)
                  : undefined}
              </Field>
            </dl>
            {!!customFields.length && (
              <div className="grid gap-3 border-t pt-4">
                <h3 className="text-sm font-medium">Custom fields</h3>
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {customFields.map((field) => {
                    const value = contact.customFields[field.key]
                    return (
                      <Field key={field._id} label={field.label}>
                        {typeof value === "boolean" ? (value ? "Yes" : "No") : value}
                      </Field>
                    )
                  })}
                </dl>
              </div>
            )}
          </>
        )}
      </Panel>
      <ConsentDetails profile={profile} sources={settings?.consentSources ?? []} />
      <TagsAndSegments profile={profile} options={options} />
    </div>
  )
}

function DetailsForm({
  contact,
  options,
  settings,
  customFields,
  close,
}: {
  contact: Contact
  options?: ContactOptions
  settings?: ProfileSettings
  customFields: ContactOptions["customFields"]
  close: () => void
}) {
  const { businessId, business } = useWorkspace()
  const update = useMutation(api.contacts.mutations.update)
  const run = useRunAction()
  const [saving, setSaving] = useState(false)
  // A draft is based on the values seen when editing began, so saving other fields preserves intervening changes.
  const [initial] = useState(contact)
  const visitDay =
    initial.lastVisitAt === undefined ? "" : dayKey(initial.lastVisitAt, business.timezone)
  const members = Object.fromEntries(
    options?.members.map((member) => [member.userId, member.name]) ?? [],
  )
  const branches = Object.fromEntries(settings?.branches.map((branch) => [branch.id, branch.name]) ?? [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    const read = (key: string) => String(form.get(key) ?? "").trim()
    const fields: Update["fields"] = {}
    const clear: NonNullable<Update["clear"]> = []
    for (const key of ["firstName", "lastName", "email", "preferredService", "birthday", "leadDate", "leadBudget"] as const) {
      const value = read(key)
      if (value === (initial[key] ?? "")) continue
      if (value) fields[key] = value
      else clear.push(key)
    }
    const newLifecycle = read("lifecycleStage") as Contact["lifecycleStage"]
    if (newLifecycle !== initial.lifecycleStage) fields.lifecycleStage = newLifecycle
    const temperature = read("leadTemperature") as NonNullable<Contact["leadTemperature"]> | ""
    if (temperature !== (initial.leadTemperature ?? "")) {
      if (temperature) fields.leadTemperature = temperature
      else clear.push("leadTemperature")
    }
    const owner = read("ownerUserId") || null
    if (owner !== initial.ownerUserId) fields.ownerUserId = owner
    const branch = read("branchId")
    if (branch !== (initial.branchId ?? "")) {
      if (branch) fields.branchId = branch as Id<"branches">
      else clear.push("branchId")
    }
    const visit = read("lastVisitAt")
    if (visit !== visitDay) {
      if (visit) fields.lastVisitAt = startOfDay(visit, business.timezone)
      else clear.push("lastVisitAt")
    }
    const custom: Contact["customFields"] = {}
    for (const field of customFields) {
      const raw = read("custom:" + field.key)
      const value =
        raw === ""
          ? null
          : field.type === "boolean"
            ? raw === "true"
            : field.type === "number"
              ? Number(raw)
              : raw
      if (value !== (initial.customFields[field.key] ?? null)) custom[field.key] = value
    }
    if (Object.keys(custom).length) fields.customFields = custom
    const phone = read("phone")
    if (phone === initial.phone && !clear.length && !Object.keys(fields).length) {
      close()
      return
    }
    setSaving(true)
    try {
      const result = await run(() =>
        update({
          businessId,
          contactId: initial._id,
          phone: phone === initial.phone ? undefined : phone,
          fields,
          clear,
        }),
      )
      if (result !== undefined) {
        toast.success("Contact updated")
        close()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="grid gap-4" onSubmit={save}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1.5 text-sm">
          First name
          <Input name="firstName" defaultValue={initial.firstName} autoComplete="given-name" />
        </label>
        <label className="grid gap-1.5 text-sm">
          Last name
          <Input name="lastName" defaultValue={initial.lastName} autoComplete="family-name" />
        </label>
        <label className="grid gap-1.5 text-sm">
          Phone
          <Input name="phone" type="tel" defaultValue={initial.phone} required autoComplete="tel" />
        </label>
        <label className="grid gap-1.5 text-sm">
          Email
          <Input name="email" type="email" defaultValue={initial.email} autoComplete="email" />
        </label>
        <SelectField
          label="Lifecycle stage"
          name="lifecycleStage"
          current={initial.lifecycleStage}
          choices={lifecycle}
        />
        <SelectField
          label="Lead temperature"
          name="leadTemperature"
          current={initial.leadTemperature}
          choices={temperatures}
          empty="None"
        />
        <SelectField
          label="Owner"
          name="ownerUserId"
          current={initial.ownerUserId ?? undefined}
          choices={members}
          empty="Unassigned"
        />
        <SelectField
          label="Branch"
          name="branchId"
          current={initial.branchId}
          choices={branches}
          empty="None"
        />
        <label className="grid gap-1.5 text-sm">
          Preferred service
          <Input name="preferredService" defaultValue={initial.preferredService} />
        </label>
        <label className="grid gap-1.5 text-sm">Requested date
          <DatePicker name="leadDate" defaultValue={initial.leadDate || null} placeholder="No date" />
        </label>
        <label className="grid gap-1.5 text-sm">Budget
          <Input name="leadBudget" maxLength={100} defaultValue={initial.leadBudget} />
        </label>
        <label className="grid gap-1.5 text-sm">
          Birthday
          <Input
            name="birthday"
            placeholder="MM-DD"
            pattern="(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])"
            defaultValue={initial.birthday}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          Last visit
          <DatePicker name="lastVisitAt" defaultValue={visitDay || null} placeholder="No date" />
        </label>
      </div>
      {!!customFields.length && (
        <fieldset className="grid gap-4 border-t pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="pr-2 text-sm font-medium">Custom fields</legend>
          {customFields.map((field) => {
            const name = "custom:" + field.key
            const value = initial.customFields[field.key]
            const current = value == null ? undefined : String(value)
            if (field.type === "boolean" || field.type === "select") {
              const choices =
                field.type === "boolean"
                  ? { true: "Yes", false: "No" }
                  : Object.fromEntries(field.options?.map((option) => [option, option]) ?? [])
              return (
                <SelectField
                  key={field._id}
                  name={name}
                  label={field.label}
                  choices={choices}
                  current={current}
                  empty="Unset"
                />
              )
            }
            return (
              <label className="grid gap-1.5 text-sm" key={field._id}>
                {field.label}
                <Input
                  name={name}
                  type={field.type === "date" || field.type === "number" ? field.type : "text"}
                  step={field.type === "number" ? "any" : undefined}
                  defaultValue={current}
                />
              </label>
            )
          })}
        </fieldset>
      )}
      <div className="flex gap-2">
        <Button size="md" type="submit" loading={saving} loadingText="Saving…">
          Save details
        </Button>
        <Button size="md" type="button" variant="outline" onClick={close} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function ConsentDetails({ profile, sources }: { profile: Profile; sources: string[] }) {
  const { businessId, can } = useWorkspace()
  const setConsent = useMutation(api.contacts.mutations.setConsent)
  const optIn = useMutation(api.contacts.mutations.optIn)
  const optOut = useMutation(api.contacts.mutations.optOut)
  const update = useMutation(api.contacts.mutations.update)
  const run = useRunAction()
  const contact = profile.contact
  const [edit, setEdit] = useState<"consent" | "channels" | Channel>()
  const [saving, setSaving] = useState(false)
  const ids = { businessId, contactId: contact._id }
  const sourceOptions = Object.fromEntries(
    [...new Set(["manual", "in_person", "phone", "written", ...sources])].map((source) => [
      source,
      source.replaceAll("_", " ").replace(/^./, (first) => first.toUpperCase()),
    ]),
  )

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    const source = String(data.get("source") ?? "")
    setSaving(true)
    try {
      const result = await run(async () => {
        if (edit === "consent")
          return setConsent({
            ...ids,
            status: String(data.get("status")) as Contact["consent"]["status"],
            source,
          })
        if (edit === "channels")
          return update({
            ...ids,
            fields: {
              whatsapp: String(data.get("whatsapp")) as Contact["whatsapp"],
              sms: String(data.get("sms")) as Contact["sms"],
            },
          })
        if (!edit) return undefined
        return contact.optOut[edit] !== undefined || contact.consent.status === "do_not_message"
          ? optIn({ ...ids, channel: edit, source })
          : optOut({ ...ids, channel: edit, source })
      })
      if (result !== undefined) {
        toast.success("Communication preferences updated")
        setEdit(undefined)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel
      title="Consent and communication"
      action={
        can("contacts.edit") &&
        !edit && (
          <Button size="md" variant="outline" onClick={() => setEdit("consent")}>
            Change consent
          </Button>
        )
      }
    >
      <dl className="grid gap-4 sm:grid-cols-3">
        <Field label="Consent">
          <ConsentBadge status={contact.consent.status} />
          {contact.consent.source && (
            <span className="mt-1 block text-xs text-muted-foreground">
              {sourceOptions[contact.consent.source] ?? contact.consent.source}
            </span>
          )}
        </Field>
        {(["whatsapp", "sms"] as const).map((channel) => {
          const optedOut =
            contact.optOut[channel] !== undefined || contact.consent.status === "do_not_message"
          return (
            <Field key={channel} label={channelNames[channel]}>
              <span className="block text-sm">
                {availability[contact[channel]]}
                {optedOut ? " · Opted out" : ""}
              </span>
              {can("contacts.edit") && !edit && (
                <Button size="xs" variant="outline" className="mt-1" onClick={() => setEdit(channel)}>
                  {optedOut ? "Record opt-in" : "Opt out"} · {channelNames[channel]}
                </Button>
              )}
            </Field>
          )
        })}
      </dl>
      {can("contacts.edit") && !edit && (
        <Button size="md" variant="outline" className="w-fit" onClick={() => setEdit("channels")}>
          Edit channel availability
        </Button>
      )}
      {edit && (
        <form className="grid gap-3 rounded-xl border border-edge bg-muted/30 p-3" onSubmit={save}>
          <div className="grid gap-3 sm:grid-cols-2">
            {edit === "consent" && (
              <SelectField
                name="status"
                label="Consent status"
                current={contact.consent.status}
                choices={consentOptions}
                required
              />
            )}
            {edit === "channels" &&
              (["whatsapp", "sms"] as const).map((channel) => (
                <SelectField
                  key={channel}
                  name={channel}
                  label={channelNames[channel]}
                  choices={availability}
                  current={contact[channel]}
                  required
                />
              ))}
            {edit !== "channels" && (
              <SelectField
                name="source"
                label="Consent source"
                choices={sourceOptions}
                empty="Choose a source"
                required
              />
            )}
          </div>
          {edit === "whatsapp" || edit === "sms" ? (
            <p className="text-sm text-muted-foreground">
              {contact.optOut[edit] !== undefined || contact.consent.status === "do_not_message"
                ? `Confirm that the customer agreed to receive messages on ${channelNames[edit]}.`
                : `Stops messages to this contact on ${channelNames[edit]}.`}
            </p>
          ) : edit === "consent" &&
            (contact.optOut.whatsapp !== undefined || contact.optOut.sms !== undefined) ? (
            <p className="text-sm text-muted-foreground">
              Use Record opt-in for a channel to lift its opt-out.
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button size="md" type="submit" loading={saving} loadingText="Saving…">
              {edit === "consent"
                ? "Save consent"
                : edit === "channels"
                  ? "Save availability"
                  : "Confirm preference"}
            </Button>
            <Button size="md" type="button" variant="outline" onClick={() => setEdit(undefined)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {!!profile.consentHistory.length && (
        <details className="border-t border-dashed pt-3">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">Consent history</summary>
          <ul className="mt-2 divide-y text-sm">
            {profile.consentHistory.map((event) => (
              <li key={event._id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {consentOptions[event.to]}
                  {event.channel ? ` · ${channelNames[event.channel]}` : ""} ·{" "}
                  {sourceOptions[event.source] ?? event.source}
                </span>
                <RelativeTime at={event.at} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  )
}

function TagsAndSegments({ profile, options }: Pick<OverviewProps, "profile" | "options">) {
  const { businessId, can } = useWorkspace()
  const bulk = useMutation(api.contacts.mutations.bulk)
  const run = useRunAction()
  const [busy, setBusy] = useState(false)
  const tagOptions = options?.tags.filter((tag) => !profile.contact.tagIds.includes(tag._id)) ?? []

  async function change(type: "addTag" | "removeTag", tagId: Id<"tags">) {
    if (busy) return
    setBusy(true)
    try {
      const result = await run(() =>
        bulk({ businessId, selection: { ids: [profile.contact._id] }, action: { type, tagId } }),
      )
      if (result !== undefined) toast.success(type === "addTag" ? "Tag added" : "Tag removed")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title="Tags and segments">
      <div className="grid gap-2">
        <h3 className="text-sm font-medium">Tags</h3>
        <div className="flex flex-wrap items-center gap-2">
          {profile.tags.length ? (
            profile.tags.map((tag) =>
              can("contacts.edit") ? (
                <Button
                  key={tag._id}
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  aria-label={`Remove tag ${tag.name}`}
                  onClick={() => change("removeTag", tag._id)}
                >
                  {tag.name} <span aria-hidden>×</span>
                </Button>
              ) : (
                <TagChip key={tag._id} label={tag.name} />
              ),
            )
          ) : (
            <p className="text-sm text-muted-foreground">No tags</p>
          )}
        </div>
        {can("contacts.edit") && !!tagOptions.length && (
          <TagPicker
            label="Add tag"
            value=""
            options={tagOptions.map((tag) => ({ value: tag._id, label: tag.name }))}
            onChange={(value) => {
              const tag = tagOptions.find((item) => item._id === value)
              if (tag) void change("addTag", tag._id)
            }}
          />
        )}
      </div>
      <div className="grid gap-2 border-t pt-3">
        <h3 className="text-sm font-medium">Segments</h3>
        <div className="flex flex-wrap gap-2">
          {profile.segments.length ? (
            profile.segments.map((segment) => <TagChip key={segment.id} label={segment.name} />)
          ) : (
            <p className="text-sm text-muted-foreground">No segments</p>
          )}
        </div>
      </div>
    </Panel>
  )
}
