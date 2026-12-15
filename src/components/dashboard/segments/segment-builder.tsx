"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { validateRules, type Rule, type Rules } from "../../../../convex/segments/rules"
import { BackLink, ControlSkeleton, DataTable, LineSkeleton, PageBody, PageHeader, Panel, selectClassName, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { FormField, LinkButton } from "@/components/dashboard/messaging/form"
import { cn } from "@/lib/utils"
import { IconPlus, IconTrash } from "@tabler/icons-react"
import { defaultValue, ENUM_OPTIONS, FIELD_LABELS, OP_LABELS, operatorsFor, valueKind, type CustomField } from "./rule-catalog"

type Options = NonNullable<ReturnType<typeof useOptions>>
function useOptions() {
    return useWorkspaceQuery(api.segments.queries.ruleOptions, {})
}

const EMPTY: Rules = { match: "all", include: [], exclude: [] }

/** Spec §7.4 builder: `/dashboard/segments/new` and `/dashboard/segments/[segmentId]`. */
export function SegmentBuilder({ segmentId }: { segmentId?: Id<"segments"> }) {
    const data = useWorkspaceQuery(api.segments.queries.get, segmentId ? { segmentId } : "skip")
    const options = useOptions()
    if ((segmentId && data === undefined) || !options) return <BuilderSkeleton existing={!!segmentId} />
    return <BuilderForm key={data?.segment._id ?? "new"} segment={data?.segment} summary={data?.summary} options={options} />
}

function BuilderForm({ segment, summary, options }: { segment?: Doc<"segments">; summary?: string; options: Options }) {
    const router = useRouter()
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const editable = can("campaigns.manage") && !segment?.archivedAt
    const [name, setName] = useState(segment?.name ?? "")
    const [description, setDescription] = useState(segment?.description ?? "")
    const [rules, setRules] = useState<Rules>(segment?.rules ?? EMPTY)
    const [saving, setSaving] = useState(false)
    const create = useMutation(api.segments.mutations.create)
    const update = useMutation(api.segments.mutations.update)
    const recount = useMutation(api.segments.mutations.recount)
    const isStatic = segment?.type === "static"
    const errors = validateRules(rules)
    const incomplete = [...rules.include, ...rules.exclude].some(rule => rule.op === "" || rule.field === "")

    async function save() {
        setSaving(true)
        const result = await run(() => segment
            ? update({ businessId, segmentId: segment._id, name, description, ...(isStatic ? {} : { rules }) })
            : create({ businessId, name, description: description || undefined, type: "dynamic", rules }))
        setSaving(false)
        if (result === undefined) return
        toast.success(segment ? "Segment saved. The count is updating." : "Segment created")
        if (!segment && result) router.replace(`/dashboard/segments/${result}`)
    }

    return (
        <PageBody>
            <PageHeader title={segment ? segment.name : "New segment"} breadcrumb={<BackLink href="/dashboard/segments">Segments</BackLink>}
                actions={segment && <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={segment.type} />
                    {segment.archivedAt && <StatusBadge status="archived" />}
                    {can("campaigns.manage") && !segment.archivedAt && <LinkButton href={`/dashboard/campaigns/new?segmentId=${segment._id}`}>Use in campaign</LinkButton>}
                </div>} />
            <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <form className="grid min-w-0 content-start gap-5" onSubmit={event => { event.preventDefault(); void save() }}>
                    <Panel title="Details">
                        <fieldset disabled={!editable} className="grid gap-4">
                            <FormField id="seg-name" label="Name"><Input id="seg-name" value={name} onChange={event => setName(event.target.value)} maxLength={80} required /></FormField>
                            <FormField id="seg-description" label="Description (optional)"><Input id="seg-description" value={description} onChange={event => setDescription(event.target.value)} maxLength={200} /></FormField>
                        </fieldset>
                    </Panel>
                    {isStatic ? <StaticMembers segment={segment!} /> : (
                        <>
                            <RuleGroup title="Include contacts where…" rules={rules.include} options={options} disabled={!editable}
                                match={rules.match} onMatch={match => setRules({ ...rules, match })} onChange={include => setRules({ ...rules, include })} />
                            <RuleGroup title="Exclude contacts where…" description="A contact matching any of these is left out." rules={rules.exclude} options={options} disabled={!editable}
                                onChange={exclude => setRules({ ...rules, exclude })} />
                            {errors.length > 0 && !incomplete && <p role="alert" className="text-sm text-destructive">{errors[0]}</p>}
                        </>
                    )}
                    {editable && (
                        <div className="flex flex-wrap justify-end gap-2 border-t border-sidebar-border pt-4">
                            {segment && !isStatic && <Button size="md" type="button" variant="outline" onClick={() => run(() => recount({ businessId, segmentId: segment._id }))}>Recount now</Button>}
                            <Button size="md" type="submit" loading={saving} loadingText={segment ? "Saving…" : "Creating…"} disabled={!name.trim() || (!isStatic && errors.length > 0)}>{segment ? "Save segment" : "Create segment"}</Button>
                        </div>
                    )}
                </form>
                <aside className="min-w-0 lg:sticky lg:top-4 lg:self-start">
                    {isStatic ? (
                        <Panel title="Contacts" bodyClassName="gap-1"><p className="text-3xl leading-none font-semibold tracking-tight tabular-nums">{segment!.contactCount}</p><p className="mt-1 text-sm text-muted-foreground">{summary}</p></Panel>
                    ) : <Preview rules={rules} valid={errors.length === 0} saved={segment} />}
                </aside>
            </div>
        </PageBody>
    )
}

/** One rule as a bar per control, in the rule row's card. */
function RuleRowSkeleton({ value = "flex-1" }: { value?: string }) {
    return (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-card p-2.5 shadow-xs">
            <Skeleton className="h-8 w-48 rounded-lg" /><Skeleton className="h-8 w-52 rounded-lg" /><Skeleton className={cn("h-8 min-w-40 rounded-lg", value)} />
            <Skeleton className="ml-auto size-7 rounded-lg" />
        </div>
    )
}

/** The builder before the segment and rule options load: same header, cards and estimate panel, with bars for values. */
function BuilderSkeleton({ existing }: { existing: boolean }) {
    const { can } = useWorkspace()
    const editable = can("campaigns.manage")
    const empty = (text: string) => <p className="rounded-xl border border-dashed border-edge px-4 py-5 text-center text-sm text-muted-foreground">{text}</p>
    return (
        <PageBody>
            <PageHeader title={existing ? <LineSkeleton bar="w-48" /> : "New segment"} breadcrumb={<BackLink href="/dashboard/segments">Segments</BackLink>}
                actions={existing && <div aria-hidden className="flex flex-wrap items-center gap-2">
                    <Skeleton className="h-5.5 w-16 rounded-md" />{editable && <Skeleton className="h-9 w-32 rounded-xl" />}
                </div>} />
            <div aria-hidden className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="grid min-w-0 content-start gap-5">
                    <Panel title="Details">
                        <div className="grid gap-4">
                            <FormField id="seg-name-loading" label="Name"><ControlSkeleton /></FormField>
                            <FormField id="seg-description-loading" label="Description (optional)"><ControlSkeleton /></FormField>
                        </div>
                    </Panel>
                    <Panel title="Include contacts where…" bodyClassName="gap-3 bg-muted/30">
                        {existing ? <ul className="grid gap-2"><li><RuleRowSkeleton /></li><li><RuleRowSkeleton value="w-24 flex-none" /></li></ul> : empty("No rules: every contact is included.")}
                        {editable && <Skeleton className="h-7 w-24 rounded-lg" />}
                    </Panel>
                    <Panel title="Exclude contacts where…" description="A contact matching any of these is left out." bodyClassName="gap-3 bg-muted/30">
                        {existing ? <Skeleton className="h-16 rounded-xl" /> : empty("Nothing excluded.")}
                        {editable && <Skeleton className="h-7 w-24 rounded-lg" />}
                    </Panel>
                    {editable && <div className="flex flex-wrap justify-end gap-2 border-t border-sidebar-border pt-4">
                        {existing && <Skeleton className="h-9 w-28 rounded-xl" />}<Skeleton className="h-9 w-32 rounded-xl" />
                    </div>}
                </div>
                <aside className="min-w-0 lg:sticky lg:top-4 lg:self-start"><Panel title="Estimated contacts"><PreviewSkeleton /></Panel></aside>
            </div>
            <span role="status" className="sr-only">Loading segment…</span>
        </PageBody>
    )
}

/** The estimate's figure, summary and channel split while the count runs. */
function PreviewSkeleton() {
    return (
        <div aria-hidden className="grid gap-4">
            <div>
                <LineSkeleton className="text-3xl leading-none" bar="w-14" />
                <LineSkeleton className="mt-2 text-sm" bar="w-48" />
            </div>
            <dl className="grid grid-cols-2 divide-x divide-edge rounded-lg border border-edge bg-muted/30 text-sm">
                {["On WhatsApp", "SMS only"].map(label => <div key={label} className="grid gap-0.5 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">{label}</dt><dd><LineSkeleton bar="w-8" /></dd>
                </div>)}
            </dl>
        </div>
    )
}

function RuleGroup({ title, description, rules, onChange, options, disabled, match, onMatch }: {
    title: string; description?: string; rules: Rule[]; onChange: (rules: Rule[]) => void; options: Options; disabled: boolean
    match?: Rules["match"]; onMatch?: (match: Rules["match"]) => void
}) {
    return (
        <Panel title={title} description={description} bodyClassName="gap-3 bg-muted/30" actions={onMatch && rules.length > 1 && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">Match
                <select className={selectClassName} value={match} disabled={disabled} onChange={event => onMatch(event.target.value as Rules["match"])}>
                    <option value="all">all rules</option><option value="any">any rule</option>
                </select>
            </label>
        )}>
            {rules.length === 0 && <p className="rounded-xl border border-dashed border-edge px-4 py-5 text-center text-sm text-muted-foreground">{onMatch ? "No rules: every contact is included." : "Nothing excluded."}</p>}
            <ul className="grid gap-2 empty:hidden">
                {rules.map((rule, index) => (
                    <li key={index}><RuleRow rule={rule} options={options} disabled={disabled}
                        onChange={next => onChange(rules.map((item, i) => i === index ? next : item))}
                        onRemove={() => onChange(rules.filter((_, i) => i !== index))} /></li>
                ))}
            </ul>
            {!disabled && <Button type="button" variant="ghost" size="sm" className="w-fit text-primary hover:bg-primary/8 hover:text-primary" onClick={() => onChange([...rules, { field: "lastInteractionAt", op: "more_than_days_ago", value: 60 }])}><IconPlus aria-hidden />Add rule</Button>}
        </Panel>
    )
}

function RuleRow({ rule, options, disabled, onChange, onRemove }: { rule: Rule; options: Options; disabled: boolean; onChange: (rule: Rule) => void; onRemove: () => void }) {
    const custom = options.customFields as CustomField[]
    const ops = operatorsFor(rule.field, custom)
    const kind = valueKind(rule.field, rule.op, custom)
    const setField = (field: string) => {
        const op = operatorsFor(field, custom)[0] ?? ""
        onChange({ field, op, value: defaultValue(valueKind(field, op, custom)) })
    }
    const setOp = (op: string) => {
        const next = valueKind(rule.field, op, custom)
        onChange({ field: rule.field, op, value: next === kind ? rule.value : defaultValue(next) })
    }
    const value = rule.value as never
    const pick = (items: Array<{ value: string; label: string }>, placeholder: string) => (
        <select aria-label="Value" className={cn(selectClassName, "min-w-40 flex-1")} value={(value as string) ?? ""} disabled={disabled} onChange={event => onChange({ ...rule, value: event.target.value })}>
            <option value="">{placeholder}</option>
            {items.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
    )
    const customField = custom.find(item => `custom.${item.key}` === rule.field)
    return (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-card p-2.5 shadow-xs">
            <select aria-label="Field" className={cn(selectClassName, "w-48")} value={rule.field} disabled={disabled} onChange={event => setField(event.target.value)}>
                {Object.entries(FIELD_LABELS).map(([field, label]) => <option key={field} value={field}>{label}</option>)}
                {custom.length > 0 && <optgroup label="Custom fields">{custom.map(item => <option key={item.key} value={`custom.${item.key}`}>{item.label}</option>)}</optgroup>}
            </select>
            <select aria-label="Condition" className={cn(selectClassName, "w-52")} value={rule.op} disabled={disabled} onChange={event => setOp(event.target.value)}>
                {ops.map(op => <option key={op} value={op}>{OP_LABELS[op] ?? op}</option>)}
            </select>
            {kind === "days" && <Input aria-label="Days" type="number" min={0} max={3650} className="h-8 w-24 rounded-lg" value={value ?? ""} disabled={disabled} onChange={event => onChange({ ...rule, value: event.target.value === "" ? "" : Number(event.target.value) })} />}
            {kind === "date" && <DatePicker aria-label="Date" className="w-44 rounded-lg" value={typeof value === "string" && value ? value : null} disabled={disabled} onValueChange={day => onChange({ ...rule, value: day ?? "" })} />}
            {kind === "number" && <Input aria-label="Number" type="number" className="h-8 w-28 rounded-lg" value={value ?? ""} disabled={disabled} onChange={event => onChange({ ...rule, value: event.target.value === "" ? "" : Number(event.target.value) })} />}
            {kind === "text" && (customField?.type === "select" && customField.options
                ? pick(customField.options.map(option => ({ value: option, label: option })), "Choose…")
                : <Input aria-label="Value" className="h-8 min-w-40 flex-1 rounded-lg" value={(value as string) ?? ""} disabled={disabled} onChange={event => onChange({ ...rule, value: event.target.value })} />)}
            {kind === "enum" && pick(ENUM_OPTIONS[rule.field] ?? [], "Choose…")}
            {kind === "tag" && pick(options.tags.map(tag => ({ value: tag._id, label: tag.name })), options.tags.length ? "Choose a tag" : "No tags yet")}
            {kind === "member" && pick(options.members.map(member => ({ value: member.userId, label: member.name })), "Choose a team member")}
            {kind === "branch" && pick(options.branches.map(branch => ({ value: branch._id, label: branch.name })), "Choose a branch")}
            {kind === "campaign" && pick(options.campaigns.map(campaign => ({ value: campaign._id, label: campaign.name })), options.campaigns.length ? "Choose a campaign" : "No campaigns sent yet")}
            {kind === "campaignText" && <>
                <select aria-label="Campaign" className={cn(selectClassName, "min-w-40 flex-1")} value={(rule.value as { campaignId?: string })?.campaignId ?? ""} disabled={disabled}
                    onChange={event => onChange({ ...rule, value: { ...(rule.value as object), campaignId: event.target.value } })}>
                    <option value="">Choose a campaign</option>
                    {options.campaigns.map(campaign => <option key={campaign._id} value={campaign._id}>{campaign.name}</option>)}
                </select>
                <Input aria-label="Words" className="h-8 min-w-32 flex-1 rounded-lg" placeholder="e.g. book" value={(rule.value as { text?: string })?.text ?? ""} disabled={disabled}
                    onChange={event => onChange({ ...rule, value: { ...(rule.value as object), text: event.target.value } })} />
            </>}
            {!disabled && <Button type="button" variant="ghost" size="icon-sm" className="ml-auto text-muted-foreground hover:text-destructive" onClick={onRemove} aria-label="Remove rule"><IconTrash aria-hidden /></Button>}
        </div>
    )
}

/** Live estimate, refreshed 400 ms after the last change (§7.4). */
function Preview({ rules, valid, saved }: { rules: Rules; valid: boolean; saved?: Doc<"segments"> }) {
    const [debounced, setDebounced] = useState(rules)
    useEffect(() => {
        const timer = setTimeout(() => setDebounced(rules), 400)
        return () => clearTimeout(timer)
    }, [rules])
    const preview = useWorkspaceQuery(api.segments.queries.preview, valid ? { rules: debounced } : "skip")
    return (
        <Panel title="Estimated contacts">
            {!valid ? <p className="text-sm text-muted-foreground">Finish the rules to see who&apos;s included.</p> : !preview ? <PreviewSkeleton /> : (
                <div className="grid gap-4" aria-live="polite">
                    <div>
                        <p className="text-3xl leading-none font-semibold tracking-tight tabular-nums">{preview.estimatedCount.toLocaleString()}{!preview.exact && <span className="ml-1.5 text-sm font-normal tracking-normal text-muted-foreground">estimated</span>}</p>
                        <p className="mt-2 text-sm text-muted-foreground">{preview.summary}</p>
                    </div>
                    <dl className="grid grid-cols-2 divide-x divide-edge rounded-lg border border-edge bg-muted/30 text-sm">
                        <div className="grid gap-0.5 px-3 py-2"><dt className="text-xs text-muted-foreground">On WhatsApp</dt><dd className="font-medium tabular-nums">{preview.channel.whatsapp}</dd></div>
                        <div className="grid gap-0.5 px-3 py-2"><dt className="text-xs text-muted-foreground">SMS only</dt><dd className="font-medium tabular-nums">{preview.channel.smsOnly}</dd></div>
                    </dl>
                    {preview.warnings.map(warning => <p key={warning} className="rounded-lg border border-amber-500/25 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{warning}</p>)}
                    {preview.sample.length > 0 && (
                        <div><h3 className="text-xs font-medium text-muted-foreground">Sample</h3>
                            <ul className="mt-1 divide-y divide-edge text-sm">{preview.sample.map(contact => <li className="py-1.5" key={contact._id}>{[contact.firstName, contact.lastName].filter(Boolean).join(" ") || contact.phone}</li>)}</ul>
                        </div>
                    )}
                    {saved && <p className="border-t border-edge pt-3 text-xs text-muted-foreground">Saved count: {saved.countStatus === "fresh" ? saved.contactCount.toLocaleString() : "updating…"}</p>}
                </div>
            )}
        </Panel>
    )
}

function StaticMembers({ segment }: { segment: Doc<"segments"> }) {
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.segments.queries.members, { segmentId: segment._id }, 50)
    return (
        <Panel title="Members" description="Static segments list contacts added by hand or from an upload.">
            <DataTable rows={results} getRowId={row => row._id} loading={status === "LoadingFirstPage"}
                loadMore={status === "CanLoadMore" ? () => loadMore(50) : undefined} loadingMore={status === "LoadingMore"}
                empty={<p className="text-sm text-muted-foreground">No contacts in this segment.</p>}
                columns={[
                    { id: "name", header: "Name", accessorFn: row => [row.firstName, row.lastName].filter(Boolean).join(" ") || "—" },
                    { id: "phone", header: "Phone", accessorFn: row => row.phone },
                    { id: "consent", header: "Consent", accessorFn: row => row.consent, meta: { skeleton: "pill" }, cell: ({ row }) => <StatusBadge status={row.original.consent} /> },
                ]} />
        </Panel>
    )
}
