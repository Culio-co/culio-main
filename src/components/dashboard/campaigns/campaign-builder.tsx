"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { toast } from "sonner"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { TEMPLATE_VARIABLES } from "../../../../convex/templates/rules"
import { zonedTimeToEpoch } from "../../../../convex/lib/time"
import { IconArrowLeft, IconArrowRight, IconCheck, IconX } from "@tabler/icons-react"
import { BackLink, cardClassName, ConfirmDialog, EmptyState, LineSkeleton, Money, PageBody, PageHeader, StatusBadge, SystemBanner, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { PhonePreview } from "@/components/dashboard/messaging"
import { FormField, LinkButton, Panel } from "@/components/dashboard/messaging/form"
import { SegmentPicker } from "@/components/dashboard/segments/segment-picker"
import { TemplatePicker } from "@/components/dashboard/templates/template-picker"
import { VARIABLE_LABELS } from "@/components/dashboard/templates/labels"
import { DEFAULT_OPT_OUT, GOALS, STRATEGIES, type Strategy } from "./labels"

const STEPS = ["Goal", "Audience", "Channel", "Message", "Review", "Launch"] as const
type Campaign = Doc<"campaigns">

/** Spec §7.5 builder at `/dashboard/campaigns/[campaignId]/edit`: six steps, autosaved, resumable from `builderStep`. */
export function CampaignBuilder({ campaignId }: { campaignId: Id<"campaigns"> }) {
    const data = useWorkspaceQuery(api.campaigns.queries.get, { campaignId })
    if (data === undefined) return <BuilderSkeleton />
    if (data.campaign.status !== "draft") {
        return <PageBody><EmptyState title="This campaign can't be edited" body={`It is ${data.campaign.status.replaceAll("_", " ")}. Duplicate it to make changes.`}
            actions={<LinkButton variant="outline" href={`/dashboard/campaigns/${campaignId}`}>View campaign</LinkButton>} /></PageBody>
    }
    return <Builder key={data.campaign._id} data={data} />
}

/** The step list as the builder draws it; `current` highlights a step, or none while the campaign loads. */
function StepList({ current, onGo }: { current?: number; onGo?: (step: number) => void }) {
    return (
        <nav aria-label="Campaign steps" className="min-w-0">
            <ol className="flex gap-1 overflow-x-auto rounded-xl border border-edge bg-card p-1 [scrollbar-width:none]">
                {STEPS.map((label, index) => (
                    <li key={label} className="shrink-0">
                        <Button variant="ghost" size="sm" aria-current={index === current ? "step" : undefined} onClick={() => onGo?.(index)}
                            className="group/step h-8 gap-2 rounded-lg px-2.5 text-muted-foreground aria-[current=step]:bg-primary/8 aria-[current=step]:text-primary">
                            <span className={cn("grid size-5 place-items-center rounded-full text-xs font-medium tabular-nums",
                                current !== undefined && index < current ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                                "group-aria-[current=step]/step:bg-primary group-aria-[current=step]/step:text-primary-foreground")}>
                                {index + 1}<span className="sr-only">.</span>
                            </span>
                            {" "}{label}
                        </Button>
                    </li>
                ))}
            </ol>
        </nav>
    )
}

/** The builder before the campaign loads: real header text and steps, a step card of option placeholders, and the estimate. */
/** The builder's frame while a campaign loads, or while `/campaigns/new` is still creating the draft. */
export function BuilderSkeleton({ label = "Loading campaign…" }: { label?: string }) {
    return (
        <PageBody>
            <PageHeader title={<LineSkeleton bar="w-44" />} breadcrumb={<BackLink href="/dashboard/campaigns">Campaigns</BackLink>}
                description="Changes save automatically." actions={<Skeleton className="h-5.5 w-12 rounded-md" />} />
            <div inert><StepList /></div>
            <div aria-hidden className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
                <div className={cn(cardClassName, "grid content-start gap-6 p-5 sm:p-6")}>
                    <div className="grid min-w-0 gap-3">
                        <Skeleton className="h-5.5 w-16 rounded-md" />
                        <div className="grid gap-1">
                            <LineSkeleton className="text-xl leading-tight" bar="w-48" />
                            <LineSkeleton className="text-sm" bar="w-80" />
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            {GOALS.map((goal, index) => <div key={goal.value} className={optionCardClassName}>
                                {/* The loaded title is an inline span, so its line takes the card's own line height. */}
                                <LineSkeleton bar={index % 2 ? "w-28" : "w-20"} />
                                <LineSkeleton className="mt-0.5 text-sm" bar="w-48" />
                                <LineSkeleton className="mt-2 text-xs" bar="w-32" />
                            </div>)}
                        </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-edge pt-4">
                        <Skeleton className="h-9 w-20 rounded-xl" /><Skeleton className="h-9 w-20 rounded-xl" />
                    </div>
                </div>
                <aside className="grid min-w-0 content-start gap-5 lg:sticky lg:top-4"><EstimatePanel estimate={undefined} /></aside>
            </div>
            <span role="status" className="sr-only">{label}</span>
        </PageBody>
    )
}

type BuilderData = FunctionReturnType<typeof api.campaigns.queries.get>

function Builder({ data }: { data: BuilderData }) {
    const { campaign } = data
    const { businessId, can } = useWorkspace()
    const run = useRunAction()
    const update = useMutation(api.campaigns.mutations.update)
    const editable = can("campaigns.manage")
    const [step, setStep] = useState(Math.min(Math.max(campaign.builderStep, 1), STEPS.length) - 1)
    const estimate = useWorkspaceQuery(api.campaigns.queries.estimate, { campaignId: campaign._id })
    const channels = useWorkspaceQuery(api.channels.queries.list, {})
    const save = (patch: Omit<Parameters<typeof update>[0], "businessId" | "campaignId">) => run(() => update({ businessId, campaignId: campaign._id, ...patch }))
    const [previewSlot, setPreviewSlot] = useState<HTMLDivElement | null>(null)
    const go = (next: number) => {
        setStep(next)
        if (editable) void save({ builderStep: next + 1 })
    }

    return (
        <PageBody>
            <PageHeader title={campaign.name} breadcrumb={<BackLink href="/dashboard/campaigns">Campaigns</BackLink>}
                description="Changes save automatically." actions={<StatusBadge status="draft" />} />
            {campaign.failureDetail && <SystemBanner severity="warning">Changes requested: {campaign.failureDetail}</SystemBanner>}
            <StepList current={step} onGo={go} />
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
                <div className={cn(cardClassName, "grid content-start gap-6 p-5 sm:p-6")}>
                    <div className="grid min-w-0 gap-3">
                        <span className="w-fit rounded-md border border-edge bg-muted/50 px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">Step {step + 1}/{STEPS.length}</span>
                        <fieldset disabled={!editable} className="grid min-w-0 gap-6">
                        {step === 0 && <GoalStep campaign={campaign} save={save} />}
                        {step === 1 && <AudienceStep campaign={campaign} save={save} />}
                        {step === 2 && <ChannelStep campaign={campaign} save={save} connected={channels?.filter(c => c.status === "connected").map(c => c.type) ?? []} />}
                        {step === 3 && <MessageStep campaign={campaign} save={save} template={data.template} previewSlot={previewSlot} />}
                        {step === 4 && <ReviewStep campaign={campaign} save={save} data={data} estimate={estimate} />}
                        {step === 5 && <LaunchStep campaign={campaign} estimate={estimate} />}
                        </fieldset>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-edge pt-4">
                        <Button size="md" variant="outline" disabled={step === 0} onClick={() => go(step - 1)}><IconArrowLeft aria-hidden /> Back</Button>
                        {step < STEPS.length - 1 && <Button size="md" onClick={() => go(step + 1)}>Next <IconArrowRight aria-hidden /></Button>}
                    </div>
                </div>
                <aside className="grid min-w-0 content-start gap-5 lg:sticky lg:top-4">
                    <div ref={setPreviewSlot} className="grid gap-5 empty:hidden" />
                    <EstimatePanel estimate={estimate} />
                </aside>
            </div>
        </PageBody>
    )
}

type Save = (patch: Record<string, unknown>) => Promise<unknown>
type Estimate = FunctionReturnType<typeof api.campaigns.queries.estimate> | undefined

function EstimatePanel({ estimate }: { estimate: Estimate }) {
    return (
        <Panel title="Audience estimate">
            {!estimate ? (
                <dl aria-hidden className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm [&_dd]:text-right">
                    {/* The same rows with bars for the figures while the estimate runs. */}
                    {["Audience", "Reachable on WhatsApp", "Reachable by SMS", "No consent", "Opted out", "Invalid number", "No usable channel", "WhatsApp cost", "SMS credits"].map(label => {
                        const rule = label === "WhatsApp cost" && "mt-1 border-t border-edge pt-3"
                        return [
                            <dt key={label} className={cn("text-muted-foreground", rule)}>{label}</dt>,
                            <dd key={label + " value"} className={cn("flex justify-end", rule)}><LineSkeleton bar={label === "WhatsApp cost" ? "w-12" : "w-6"} /></dd>,
                        ]
                    })}
                </dl>
            ) : (
                <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm [&_dd]:text-right [&_dd]:font-medium" aria-live="polite">
                    <dt className="text-muted-foreground">Audience</dt><dd className="tabular-nums">{estimate.audience.toLocaleString()}{!estimate.exact && " (est.)"}</dd>
                    <dt className="text-muted-foreground">Reachable on WhatsApp</dt><dd className="tabular-nums">{estimate.whatsappReachable.toLocaleString()}</dd>
                    <dt className="text-muted-foreground">Reachable by SMS</dt><dd className="tabular-nums">{estimate.smsReachable.toLocaleString()}</dd>
                    <dt className="text-muted-foreground">No consent</dt><dd className="tabular-nums">{estimate.excluded.noConsent}</dd>
                    <dt className="text-muted-foreground">Opted out</dt><dd className="tabular-nums">{estimate.excluded.optedOut}</dd>
                    <dt className="text-muted-foreground">Invalid number</dt><dd className="tabular-nums">{estimate.excluded.invalid}</dd>
                    <dt className="text-muted-foreground">No usable channel</dt><dd className="tabular-nums">{estimate.excluded.noChannel}</dd>
                    <dt className="mt-1 border-t border-edge pt-3 text-muted-foreground">WhatsApp cost</dt><dd className="mt-1 border-t border-edge pt-3 tabular-nums"><Money minor={estimate.whatsappCostMinor} currency={estimate.currency} /></dd>
                    <dt className="text-muted-foreground">SMS credits</dt><dd className="tabular-nums">{estimate.smsCredits}</dd>
                </dl>
            )}
            <p className="text-xs text-muted-foreground">Demo channels are free. Costs are estimates.</p>
        </Panel>
    )
}

/** The step's question heading, as in the Figma builder. */
function StepIntro({ title, description }: { title: string; description?: ReactNode }) {
    return (
        <div className="grid gap-1">
            <h2 className="text-xl leading-tight font-medium tracking-tight">{title}</h2>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
    )
}

/** A titled block inside the step card, separated from the one above by a hairline. */
function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
    return (
        <section className="grid min-w-0 gap-4 border-t border-edge pt-5 first:border-t-0 first:pt-0">
            <div className="grid gap-0.5">
                <h3 className="text-base leading-tight font-medium tracking-tight">{title}</h3>
                {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
            {children}
        </section>
    )
}

const optionCardClassName = "rounded-xl border border-edge bg-card p-3.5 text-left transition-colors hover:border-primary/40"

function GoalStep({ campaign, save }: { campaign: Campaign; save: Save }) {
    return (
        <>
            <StepIntro title="What's the goal?" description="The goal sets recommended templates and how results are measured." />
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Campaign goal">
                {GOALS.map(goal => (
                    <button key={goal.value} type="button" role="radio" aria-checked={campaign.goal === goal.value} onClick={() => save({ goal: goal.value })}
                        className={cn(optionCardClassName, "aria-checked:border-primary aria-checked:bg-primary/5")}>
                        <span className="text-sm font-medium">{goal.label}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">{goal.description}</span>
                        <span className="mt-2 block text-xs text-muted-foreground">Success: {goal.metric}{goal.service ? " · sent as a service message" : ""}</span>
                    </button>
                ))}
            </div>
        </>
    )
}

function AudienceStep({ campaign, save }: { campaign: Campaign; save: Save }) {
    if (campaign.audience.type === "contacts") {
        return (
            <>
                <StepIntro title="Who should receive it?" description="You chose these contacts from your contact list." />
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary bg-primary/5 p-4">
                    <p className="text-2xl font-semibold tracking-tight tabular-nums">{campaign.audience.contactCount ?? 0} contacts</p>
                    <Button size="md" variant="outline" className="w-fit" onClick={() => save({ audience: { type: "segment" } })}>Use a segment instead</Button>
                </div>
            </>
        )
    }
    return (
        <>
            <StepIntro title="Who should receive it?" description="Opted-out contacts and anyone without consent are excluded automatically." />
            <FormField id="campaign-segment" label="Segment">
                <SegmentPicker id="campaign-segment" value={campaign.audience.segmentId ?? null} onChange={segmentId => save({ audience: { type: "segment", ...(segmentId ? { segmentId } : {}) } })} />
            </FormField>
            <div className="flex flex-wrap gap-2">
                <LinkButton variant="outline" size="sm" href="/dashboard/segments/new">Create new segment</LinkButton>
                <LinkButton variant="ghost" size="sm" href="/dashboard/contacts">Choose contacts instead</LinkButton>
            </div>
        </>
    )
}

function ChannelStep({ campaign, save, connected }: { campaign: Campaign; save: Save; connected: Array<"whatsapp" | "sms"> }) {
    const fallback = campaign.channelStrategy === "whatsapp_then_sms" || campaign.channelStrategy === "sms_then_whatsapp"
    return (
        <>
            <StepIntro title="Which channel?" description="Changing the channel means sending a new test message." />
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Channel strategy">
                {STRATEGIES.map(strategy => {
                    const missing = strategy.channels.filter(channel => !connected.includes(channel))
                    return (
                        <label key={strategy.value} className={cn(optionCardClassName, "flex cursor-pointer items-start gap-3 has-checked:border-primary has-checked:bg-primary/5 has-disabled:cursor-not-allowed has-disabled:opacity-60 has-disabled:hover:border-edge")}>
                            <input type="radio" name="strategy" className="mt-0.5 size-4 shrink-0 accent-primary" checked={campaign.channelStrategy === strategy.value} disabled={missing.length > 0}
                                onChange={() => save({ channelStrategy: strategy.value as Strategy })} />
                            <span>
                                <span className="text-sm font-medium">{strategy.label}</span>
                                {missing.length > 0 && <span className="mt-0.5 block text-sm text-muted-foreground">Connect {missing.map(c => c === "sms" ? "SMS" : "WhatsApp").join(" and ")} to use this.</span>}
                            </span>
                        </label>
                    )
                })}
            </div>
            {fallback && (
                <FormField id="fallback-minutes" label="Send the fallback after (minutes)" hint="If the first message hasn't been delivered by then, the other channel is tried.">
                    <Input id="fallback-minutes" type="number" min={5} max={10080} className="w-32" defaultValue={campaign.fallbackAfterMinutes}
                        onBlur={event => { const value = Number(event.target.value); if (value !== campaign.fallbackAfterMinutes) void save({ fallbackAfterMinutes: value }) }} />
                </FormField>
            )}
        </>
    )
}

/** Debounced autosave (600 ms) for the text fields of the message step. */
function useDebouncedSave(value: string, saved: string, onSave: (value: string) => void) {
    const latest = useRef(onSave)
    useEffect(() => { latest.current = onSave })
    useEffect(() => {
        if (value === saved) return
        const timer = setTimeout(() => latest.current(value), 600)
        return () => clearTimeout(timer)
    }, [value, saved])
}

function MessageStep({ campaign, save, template, previewSlot }: { campaign: Campaign; save: Save; template: BuilderData["template"]; previewSlot: HTMLElement | null }) {
    const strategy = STRATEGIES.find(item => item.value === campaign.channelStrategy)!
    const usesWhatsapp = strategy.channels.includes("whatsapp")
    const usesSms = strategy.channels.includes("sms")
    const smsField: "body" | "smsBody" = usesWhatsapp ? "smsBody" : "body"
    const savedSms = (smsField === "body" ? campaign.message.body : campaign.message.smsBody) ?? ""
    const [name, setName] = useState(campaign.name)
    const [description, setDescription] = useState(campaign.description ?? "")
    const [sms, setSms] = useState(savedSms)
    const [firstNameFallback, setFirstNameFallback] = useState(campaign.message.variableDefaults.first_name ?? "")
    const [ctaLabel, setCtaLabel] = useState(campaign.message.cta?.label ?? "")
    const [ctaUrl, setCtaUrl] = useState(campaign.message.cta?.url ?? "")
    const smsRef = useRef<HTMLTextAreaElement>(null)
    useDebouncedSave(name, campaign.name, value => { if (value.trim()) void save({ name: value }) })
    useDebouncedSave(description, campaign.description ?? "", value => void save({ description: value }))
    useDebouncedSave(sms, savedSms, value => void save({ message: smsField === "body" ? { body: value } : { smsBody: value || null } }))
    useDebouncedSave(firstNameFallback, campaign.message.variableDefaults.first_name ?? "", value => void save({ message: { variableDefaults: value ? { first_name: value } : {} } }))
    const templateSmsBody = template && template.channel === "both"
    const ctaComplete = ctaLabel.trim() && ctaUrl.trim()

    function insert(name: string) {
        const area = smsRef.current
        const token = `{{${name}}}`
        const start = area?.selectionStart ?? sms.length
        const end = area?.selectionEnd ?? start
        setSms(sms.slice(0, start) + token + sms.slice(end))
    }

    const previews = (
        <Panel title="Preview" bodyClassName="justify-items-center gap-5 bg-muted/30">
            {usesWhatsapp && <PhonePreview channel="whatsapp" body={template?.body ?? ""} footer={template?.footer} buttons={template?.buttons} senderName="Your business"
                templateStatus={template ? template.status : "No template"} />}
            {usesSms && <PhonePreview channel="sms" senderName="Your business" body={templateSmsBody ? template!.smsBody ?? template!.body : sms + (campaign.message.cta ? `\n\n${campaign.message.cta.label}: ${campaign.message.cta.url}` : "")} />}
        </Panel>
    )

    return (
        <>
            <StepIntro title="What should it say?" />
            <Section title="Name and description">
                <FormField id="campaign-name" label="Campaign name"><Input id="campaign-name" value={name} onChange={event => setName(event.target.value)} maxLength={80} /></FormField>
                <FormField id="campaign-description" label="Internal description (optional)"><Input id="campaign-description" value={description} onChange={event => setDescription(event.target.value)} maxLength={200} /></FormField>
            </Section>
            {usesWhatsapp && (
                <Section title="WhatsApp message" description="WhatsApp campaigns use an approved template, so they can reach people outside the 24-hour reply window.">
                    <FormField id="campaign-template" label="Template">
                        <TemplatePicker id="campaign-template" channel="whatsapp" value={campaign.message.templateId ?? null} onChange={templateId => save({ message: { templateId } })} />
                    </FormField>
                    {template && template.status !== "approved" && <SystemBanner severity="warning">“{template.name}” is {template.status === "submitted" ? "waiting for approval" : template.status}. It must be approved before launch.</SystemBanner>}
                    <div className="flex flex-wrap gap-2">
                        <LinkButton variant="outline" size="sm" href="/dashboard/templates/new?channel=whatsapp">Write a new template</LinkButton>
                        <LinkButton variant="ghost" size="sm" href="/dashboard/templates?tab=library">Browse the library</LinkButton>
                    </div>
                </Section>
            )}
            {usesSms && (
                <Section title={usesWhatsapp ? "SMS message" : "Message"} description={usesWhatsapp ? "Used for SMS sends and fallbacks." : undefined}>
                    {templateSmsBody ? <p className="text-sm text-muted-foreground">SMS uses the SMS version of “{template!.name}”.</p> : (
                        <>
                            <div className="flex flex-wrap gap-2" role="group" aria-label="Insert a variable">
                                {TEMPLATE_VARIABLES.slice(0, 7).map(variable => <Button key={variable} type="button" size="xs" variant="outline" onClick={() => insert(variable)}>{VARIABLE_LABELS[variable]}</Button>)}
                            </div>
                            <FormField id="campaign-sms" label="Text">
                                <Textarea id="campaign-sms" ref={smsRef} rows={5} value={sms} onChange={event => setSms(event.target.value)} />
                            </FormField>
                            {!/\b(stop|unsubscribe|opt[ -]?out)\b/i.test(sms) && (
                                <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => setSms(`${sms.trimEnd()} ${DEFAULT_OPT_OUT}`.trim())}>Add opt-out language</Button>
                            )}
                        </>
                    )}
                </Section>
            )}
            <Section title="Personalisation and link">
                <FormField id="first-name-fallback" label="When a contact has no first name, use" hint="For example “there” → “Hi there”.">
                    <Input id="first-name-fallback" value={firstNameFallback} onChange={event => setFirstNameFallback(event.target.value)} maxLength={30} />
                </FormField>
                <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id="cta-label" label="Button or link label (optional)"><Input id="cta-label" value={ctaLabel} onChange={event => setCtaLabel(event.target.value)} maxLength={30} /></FormField>
                    <FormField id="cta-url" label="Link"><Input id="cta-url" type="url" placeholder="https://" value={ctaUrl} onChange={event => setCtaUrl(event.target.value)} /></FormField>
                </div>
                <Button type="button" size="sm" variant="outline" className="w-fit" disabled={!ctaComplete && !campaign.message.cta}
                    onClick={() => save({ message: { cta: ctaComplete ? { label: ctaLabel.trim(), url: ctaUrl.trim() } : null } })}>
                    {ctaComplete ? "Save link" : "Remove link"}
                </Button>
            </Section>
            {previewSlot && createPortal(previews, previewSlot)}
        </>
    )
}

function ReviewStep({ campaign, save, data, estimate }: { campaign: Campaign; save: Save; data: BuilderData; estimate: Estimate }) {
    const run = useRunAction()
    const { businessId } = useWorkspace()
    const sendTest = useMutation(api.campaigns.mutations.sendTest)
    const [phone, setPhone] = useState(campaign.test?.toPhone ?? "")
    const [sending, setSending] = useState(false)
    const strategy = STRATEGIES.find(item => item.value === campaign.channelStrategy)!
    const usesSms = strategy.channels.includes("sms")
    const goal = GOALS.find(item => item.value === campaign.goal)!
    const checks: Array<[string, boolean]> = [
        ["An audience is chosen", campaign.audience.type === "contacts" || !!campaign.audience.segmentId],
        ["Someone can receive it", !!estimate && estimate.whatsappReachable + estimate.smsReachable > 0],
        ["WhatsApp template approved", !strategy.channels.includes("whatsapp") || data.template?.status === "approved"],
        ["Test message sent after your last change", !!campaign.test],
        ["Consent confirmed", goal.service || campaign.confirmations.consent],
        ...(usesSms ? [["SMS opt-out confirmed", campaign.confirmations.smsOptOut] as [string, boolean]] : []),
    ]
    return (
        <>
            <StepIntro title="Review and test" description="Check the details, send yourself a test, then confirm." />
            <Section title="Summary">
                <dl className="grid gap-x-4 gap-y-2.5 rounded-xl border border-edge bg-muted/30 p-4 text-sm sm:grid-cols-[10rem_1fr] [&_dd]:font-medium">
                    <dt className="text-muted-foreground">Goal</dt><dd>{goal.label}</dd>
                    <dt className="text-muted-foreground">Audience</dt><dd>{campaign.audience.type === "contacts" ? `${campaign.audience.contactCount ?? 0} chosen contacts` : data.segment ? `${data.segment.name}` : "Not chosen"}</dd>
                    <dt className="text-muted-foreground">Channel</dt><dd>{strategy.label}</dd>
                    <dt className="text-muted-foreground">Template</dt><dd>{data.template ? `${data.template.name} (${data.template.status})` : "None"}</dd>
                </dl>
            </Section>
            <Section title="Send yourself a test" description="Required before launch. The test isn't counted in the campaign's results.">
                <form className="flex flex-wrap items-end gap-3" onSubmit={async event => {
                    event.preventDefault()
                    setSending(true)
                    const result = await run(() => sendTest({ businessId, campaignId: campaign._id, phone }))
                    setSending(false)
                    if (result) toast.success("Test message sent")
                }}>
                    <FormField id="test-phone" label="Your phone number" className="min-w-64 flex-1"><Input id="test-phone" type="tel" value={phone} onChange={event => setPhone(event.target.value)} required /></FormField>
                    <Button size="md" type="submit" loading={sending} loadingText="Sending…" disabled={!phone.trim()}>{campaign.test ? "Send again" : "Send test"}</Button>
                </form>
                {campaign.test && <p className="text-sm text-muted-foreground">Last test sent to {campaign.test.toPhone}.</p>}
            </Section>
            <Section title="Confirm">
                {!goal.service && (
                    <label className={cn(optionCardClassName, "flex cursor-pointer items-start gap-3 text-sm has-data-checked:border-primary has-data-checked:bg-primary/5")}>
                        <Checkbox className="mt-0.5" checked={campaign.confirmations.consent} onCheckedChange={checked => save({ confirmations: { ...campaign.confirmations, consent: checked } })} />
                        I confirm these contacts agreed to receive this message.
                    </label>
                )}
                {usesSms && (
                    <label className={cn(optionCardClassName, "flex cursor-pointer items-start gap-3 text-sm has-data-checked:border-primary has-data-checked:bg-primary/5")}>
                        <Checkbox className="mt-0.5" checked={campaign.confirmations.smsOptOut} onCheckedChange={checked => save({ confirmations: { ...campaign.confirmations, smsOptOut: checked } })} />
                        The SMS tells people how to opt out.
                    </label>
                )}
            </Section>
            <Section title="Ready to launch?">
                <ul className="grid gap-2 text-sm">
                    {checks.map(([label, ok]) => (
                        <li key={label} className={cn("flex items-center gap-2.5", !ok && "text-destructive")}>
                            <span className={cn("grid size-5 shrink-0 place-items-center rounded-full [&>svg]:size-3.5", ok ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400" : "bg-destructive/10 text-destructive")}>
                                {ok ? <IconCheck aria-hidden /> : <IconX aria-hidden />}
                                <span className="sr-only">{ok ? "✓" : "✗"}</span>
                            </span>
                            {" "}{label}
                        </li>
                    ))}
                </ul>
            </Section>
        </>
    )
}

function LaunchStep({ campaign, estimate }: { campaign: Campaign; estimate: Estimate }) {
    const router = useRouter()
    const run = useRunAction()
    const workspace = useWorkspace()
    const { businessId, business, can } = workspace
    const launch = useMutation(api.campaigns.mutations.launch)
    const submit = useMutation(api.campaigns.mutations.submitForApproval)
    const approvalRequired = (workspace as unknown as { settingsSummary?: { requireCampaignApproval?: boolean } }).settingsSummary?.requireCampaignApproval ?? false
    const mustSubmit = approvalRequired && !can("campaigns.approve")
    const [mode, setMode] = useState<"now" | "schedule">("now")
    const [when, setWhen] = useState("")
    const [confirming, setConfirming] = useState(false)
    const reachable = estimate ? estimate.whatsappReachable + estimate.smsReachable : 0
    const scheduledAt = mode === "schedule" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)
        ? zonedTimeToEpoch(when.slice(0, 10), Number(when.slice(11, 13)) * 60 + Number(when.slice(14, 16)), business.timezone) : undefined
    if (!can("campaigns.send") && !mustSubmit) return <><StepIntro title="Launch" /><p className="text-sm text-muted-foreground">Ask an owner, admin or marketer to launch this campaign.</p></>

    async function go() {
        const done = await run(() => mustSubmit ? submit({ businessId, campaignId: campaign._id, scheduledAt }) : launch({ businessId, campaignId: campaign._id, scheduledAt }))
        if (done !== undefined) {
            toast.success(mustSubmit ? "Sent for approval" : scheduledAt ? "Campaign scheduled" : "Campaign launched")
            router.push(`/dashboard/campaigns/${campaign._id}`)
        }
    }

    return (
        <>
            <StepIntro title="Launch" description="Send it now or pick a time inside your send window." />
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="When to send">
                <label className={cn(optionCardClassName, "flex cursor-pointer items-center gap-3 text-sm font-medium has-checked:border-primary has-checked:bg-primary/5")}><input type="radio" name="when" className="size-4 accent-primary" checked={mode === "now"} onChange={() => setMode("now")} /> Send now</label>
                <label className={cn(optionCardClassName, "flex cursor-pointer items-center gap-3 text-sm font-medium has-checked:border-primary has-checked:bg-primary/5")}><input type="radio" name="when" className="size-4 accent-primary" checked={mode === "schedule"} onChange={() => setMode("schedule")} /> Schedule</label>
            </div>
            {mode === "schedule" && (
                <FormField id="schedule-at" label={`Date and time (${business.timezone})`} hint="Must be inside your send window.">
                    <Input id="schedule-at" type="datetime-local" className="w-64" value={when} onChange={event => setWhen(event.target.value)} />
                </FormField>
            )}
            {mustSubmit && <p className="rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-sm">Campaigns in this workspace need approval. An owner or admin will review it.</p>}
            <div className="flex flex-wrap gap-2">
                <Button size="md" disabled={(mode === "schedule" && !scheduledAt) || reachable === 0} onClick={() => setConfirming(true)}>
                    {mustSubmit ? "Submit for approval" : mode === "schedule" ? "Schedule campaign" : `Send to ${reachable.toLocaleString()} contacts`}
                </Button>
                <LinkButton variant="outline" href="/dashboard/campaigns?tab=draft">Save draft</LinkButton>
            </div>
            <ConfirmDialog open={confirming} onOpenChange={setConfirming} confirmLabel={mustSubmit ? "Submit" : mode === "schedule" ? "Schedule" : `Send to ${reachable.toLocaleString()} contacts`}
                pendingLabel={mustSubmit ? "Submitting…" : mode === "schedule" ? "Scheduling…" : "Sending…"}
                title={mustSubmit ? "Submit for approval?" : mode === "schedule" ? "Schedule this campaign?" : "Send this campaign?"}
                consequence={`${estimate?.whatsappReachable ?? 0} on WhatsApp and ${estimate?.smsReachable ?? 0} by SMS. ${(estimate?.excluded.optedOut ?? 0) + (estimate?.excluded.noConsent ?? 0)} contacts are excluded for opt-out or missing consent. ${mustSubmit ? "" : "Sending cannot be undone."}`}
                onConfirm={go} />
        </>
    )
}
