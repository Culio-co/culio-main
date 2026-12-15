"use client"

import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { TEMPLATE_CATEGORIES, TEMPLATE_VARIABLES, validateTemplate, WHATSAPP_BODY_LIMIT, type TemplateDraft } from "../../../../convex/templates/rules"
import { BackLink, ConfirmDialog, LineSkeleton, loadingFormClassName, PageBody, PageHeader, StatusBadge, SystemBanner, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { PhonePreview, PhonePreviewSkeleton } from "@/components/dashboard/messaging"
import { cn } from "@/lib/utils"
import { FormField, Panel, selectClass } from "@/components/dashboard/messaging/form"
import { CATEGORY_LABELS, CHANNEL_CHOICES, STATUS_LABELS, VARIABLE_LABELS, WHATSAPP_APPROVAL_NOTE } from "./labels"

type Button_ = Doc<"templates">["buttons"][number]
type Form = { name: string; category: string; channel: "whatsapp" | "sms" | "both"; language: string; body: string; smsBody: string; footer: string; buttons: Button_[]; waCategory: "marketing" | "utility" }

const EMPTY: Form = { name: "", category: "promo", channel: "whatsapp", language: "en", body: "", smsBody: "", footer: "Reply STOP to opt out.", buttons: [], waCategory: "marketing" }

/** Spec §7.7 editor: `/dashboard/templates/new` and `/dashboard/templates/[templateId]`. */
export function TemplateEditor({ templateId, defaults }: { templateId?: Id<"templates">; defaults?: { channel?: string; category?: string } }) {
    const data = useWorkspaceQuery(api.templates.queries.get, templateId ? { templateId } : "skip")
    const template = data?.template
    const initial: Form = template ? {
        name: template.name, category: template.category, channel: template.channel, language: template.language, body: template.body,
        smsBody: template.smsBody ?? "", footer: template.footer ?? "", buttons: template.buttons, waCategory: template.waCategory ?? "marketing",
    } : {
        ...EMPTY,
        channel: (["whatsapp", "sms", "both"].includes(defaults?.channel ?? "") ? defaults!.channel : "whatsapp") as Form["channel"],
        category: (TEMPLATE_CATEGORIES as readonly string[]).includes(defaults?.category ?? "") ? defaults!.category! : "promo",
    }
    const loading = !!templateId && data === undefined
    return <EditorForm key={loading ? "loading" : template?._id ?? "new"} template={template} initial={initial} loading={loading} />
}

/** With `loading`, the form's own fields stand in as the skeleton: greyed, inert, in their loaded sizes. */
function EditorForm({ template, initial, loading = false }: { template?: Doc<"templates">; initial: Form; loading?: boolean }) {
    const router = useRouter()
    const run = useRunAction()
    const { businessId, can, entitlements } = useWorkspace()
    const fields = useWorkspaceQuery(api.contacts.queries.filterOptions,
        can("templates.manage") && entitlements.features.custom_fields ? {} : "skip")
    const editable = can("templates.manage") && template?.status !== "archived" && template?.status !== "submitted"
    const [form, setForm] = useState<Form>(initial)
    const [saving, setSaving] = useState(false)
    const [archiving, setArchiving] = useState(false)
    const bodyRef = useRef<HTMLTextAreaElement>(null)
    const create = useMutation(api.templates.mutations.create)
    const update = useMutation(api.templates.mutations.update)
    const submit = useMutation(api.templates.mutations.submit)
    const archive = useMutation(api.templates.mutations.archive)
    const duplicate = useMutation(api.templates.mutations.duplicate)
    const dirty = JSON.stringify(form) !== JSON.stringify(initial)
    const whatsapp = form.channel !== "sms"
    const draft: TemplateDraft = {
        name: form.name, category: form.category, channel: form.channel, language: form.language, body: form.body,
        smsBody: form.channel === "both" ? form.smsBody || undefined : undefined, footer: form.footer || undefined,
        buttons: whatsapp ? form.buttons : [], waCategory: whatsapp ? form.waCategory : undefined,
    }
    const { errors, warnings } = validateTemplate(draft)
    const errorFor = (field: string) => errors.find(error => error.field === field)?.message
    const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm(current => ({ ...current, [key]: value }))

    function insertVariable(name: string) {
        const area = bodyRef.current
        const token = `{{${name}}}`
        if (!area) return set("body", form.body + token)
        const start = area.selectionStart ?? form.body.length
        const end = area.selectionEnd ?? start
        set("body", form.body.slice(0, start) + token + form.body.slice(end))
        requestAnimationFrame(() => { area.focus(); area.setSelectionRange(start + token.length, start + token.length) })
    }

    async function save() {
        setSaving(true)
        const args = {
            businessId, name: form.name, category: form.category, channel: form.channel, language: form.language, body: form.body,
            smsBody: form.channel === "both" && form.smsBody ? form.smsBody : undefined, footer: form.footer || undefined,
            buttons: whatsapp ? form.buttons : [], waCategory: whatsapp ? form.waCategory : undefined,
        }
        const id = await run(() => template ? update({ ...args, templateId: template._id }) : create(args))
        setSaving(false)
        if (!id) return
        if (!template || id !== template._id) {
            if (template) toast.success("Saved as a new draft. The approved version stays in use until this one is approved.")
            router.replace(`/dashboard/templates/${id}`)
        } else toast.success("Template saved")
    }

    const status = template?.status
    return (
        <PageBody>
            <PageHeader title={loading ? <LineSkeleton bar="w-44" /> : template ? template.name : "New template"} breadcrumb={<BackLink href="/dashboard/templates">Templates</BackLink>}
                description={template || loading ? undefined : "Write once, reuse in campaigns, automations and the Inbox."}
                actions={loading ? can("templates.manage") && (
                    <div aria-hidden className="flex flex-wrap items-center gap-2">
                        <Skeleton className="h-5.5 w-16 rounded-md" />
                        <Skeleton className="h-9 w-20 rounded-xl" />
                        <Skeleton className="h-9 w-24 rounded-xl" />
                    </div>
                ) : template && can("templates.manage") && (
                    <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={status === "submitted" ? "pending_approval" : status!} />
                        {status !== "archived" && <Button size="md" variant="ghost" onClick={() => setArchiving(true)}>Archive</Button>}
                        <Button size="md" variant="outline" onClick={async () => { const id = await run(() => duplicate({ businessId, templateId: template._id })); if (id) router.push(`/dashboard/templates/${id}`) }}>Duplicate</Button>
                    </div>
                )} />
            {status === "rejected" && <SystemBanner severity="critical">Rejected: {template?.rejectionReason ?? "No reason given."} Edit the message and resubmit.</SystemBanner>}
            {status === "submitted" && <SystemBanner>Waiting for WhatsApp approval. You can edit it again after the decision.</SystemBanner>}
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
                <form className={cn("grid min-w-0 content-start gap-5", loading && loadingFormClassName)} inert={loading} aria-busy={loading} onSubmit={event => { event.preventDefault(); void save() }}>
                    <Panel title="Details">
                        <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-2">
                            <FormField id="tpl-name" label="Template name" error={errorFor("name")} className="sm:col-span-2">
                                <Input id="tpl-name" value={form.name} onChange={event => set("name", event.target.value)} maxLength={80} required />
                            </FormField>
                            <FormField id="tpl-category" label="Category">
                                <select id="tpl-category" className={selectClass} value={form.category} onChange={event => set("category", event.target.value)}>
                                    {TEMPLATE_CATEGORIES.map(value => <option key={value} value={value}>{CATEGORY_LABELS[value] ?? value}</option>)}
                                </select>
                            </FormField>
                            <FormField id="tpl-channel" label="Channel">
                                <select id="tpl-channel" className={selectClass} value={form.channel} onChange={event => set("channel", event.target.value as Form["channel"])}>
                                    {CHANNEL_CHOICES.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
                                </select>
                            </FormField>
                            <FormField id="tpl-language" label="Language">
                                <select id="tpl-language" className={selectClass} value={form.language} onChange={event => set("language", event.target.value)}>
                                    <option value="en">English</option><option value="en_GB">English (UK)</option><option value="en_US">English (US)</option><option value="fr">French</option>
                                </select>
                            </FormField>
                            {whatsapp && (
                                <FormField id="tpl-wacategory" label="WhatsApp category" hint="Utility is for updates a customer expects (reminders, confirmations).">
                                    <select id="tpl-wacategory" className={selectClass} value={form.waCategory} onChange={event => set("waCategory", event.target.value as Form["waCategory"])}>
                                        <option value="marketing">Marketing</option><option value="utility">Utility</option>
                                    </select>
                                </FormField>
                            )}
                        </fieldset>
                    </Panel>
                    <Panel title="Message" description={whatsapp ? WHATSAPP_APPROVAL_NOTE : undefined}>
                        <fieldset disabled={!editable} className="grid gap-4">
                            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-edge bg-muted/30 p-2" role="group" aria-label="Insert a variable">
                                {TEMPLATE_VARIABLES.map(name => (
                                    <Button key={name} type="button" size="xs" variant="outline" onClick={() => insertVariable(name)}>{VARIABLE_LABELS[name] ?? name}</Button>
                                ))}
                                {fields?.customFields.map(field => (
                                    <Button key={field.key} type="button" size="xs" variant="outline" onClick={() => insertVariable("custom." + field.key)}>{field.label}</Button>
                                ))}
                            </div>
                            <FormField id="tpl-body" label={form.channel === "both" ? "WhatsApp message" : "Message"} error={errorFor("body")}
                                hint={whatsapp ? `${form.body.length}/${WHATSAPP_BODY_LIMIT} characters` : undefined}>
                                <Textarea id="tpl-body" ref={bodyRef} rows={6} value={form.body} onChange={event => set("body", event.target.value)} required />
                            </FormField>
                            {form.channel === "both" && (
                                <FormField id="tpl-smsbody" label="SMS version (optional)" error={errorFor("smsBody")} hint="A shorter version for SMS. Leave empty to reuse the WhatsApp message.">
                                    <Textarea id="tpl-smsbody" rows={3} value={form.smsBody} onChange={event => set("smsBody", event.target.value)} />
                                </FormField>
                            )}
                            <FormField id="tpl-footer" label="Footer" error={errorFor("footer")} hint="Marketing messages should tell people how to opt out.">
                                <Input id="tpl-footer" value={form.footer} onChange={event => set("footer", event.target.value)} maxLength={60} />
                            </FormField>
                            {whatsapp && (
                                <fieldset className="grid gap-2">
                                    <legend className="mb-2 text-sm font-medium">Buttons (up to 3 quick replies, or 2 link/call buttons)</legend>
                                    {form.buttons.map((button, index) => (
                                        <div key={index} className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-muted/30 p-2">
                                            <select aria-label="Button type" className={`${selectClass} w-36 bg-card`} value={button.type} onChange={event => set("buttons", form.buttons.map((b, i) => i === index ? { ...b, type: event.target.value as Button_["type"] } : b))}>
                                                <option value="quick_reply">Quick reply</option><option value="url">Link</option><option value="call">Call</option>
                                            </select>
                                            <Input aria-label="Button label" className="w-44 bg-card" maxLength={25} value={button.text} onChange={event => set("buttons", form.buttons.map((b, i) => i === index ? { ...b, text: event.target.value } : b))} />
                                            {button.type !== "quick_reply" && (
                                                <Input aria-label={button.type === "url" ? "Link" : "Phone number"} className="min-w-48 flex-1 bg-card" value={button.value ?? ""} placeholder={button.type === "url" ? "https://" : "+233…"}
                                                    onChange={event => set("buttons", form.buttons.map((b, i) => i === index ? { ...b, value: event.target.value } : b))} />
                                            )}
                                            <Button type="button" variant="ghost" size="sm" onClick={() => set("buttons", form.buttons.filter((_, i) => i !== index))}>Remove</Button>
                                        </div>
                                    ))}
                                    {errorFor("buttons") && <p role="alert" className="text-xs text-destructive">{errorFor("buttons")}</p>}
                                    {form.buttons.length < 3 && <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => set("buttons", [...form.buttons, { type: "quick_reply", text: "" }])}>Add button</Button>}
                                </fieldset>
                            )}
                            {warnings.map(warning => <p key={warning} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{warning}</p>)}
                        </fieldset>
                    </Panel>
                    {editable && (
                        <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl border border-edge bg-card p-3">
                            {template && whatsapp && (status === "draft" || status === "rejected") && (
                                <Button size="md" type="button" variant="outline" disabled={dirty || errors.length > 0} title={dirty ? "Save your changes first" : undefined}
                                    onClick={async () => { const done = await run(() => submit({ businessId, templateId: template._id })); if (done !== undefined) toast.success("Submitted for approval") }}>
                                    Submit for approval
                                </Button>
                            )}
                            <Button size="md" type="submit" loading={saving} loadingText={template ? "Saving…" : "Creating…"} disabled={errors.length > 0 || (!!template && !dirty)}>{template ? "Save changes" : "Create template"}</Button>
                        </div>
                    )}
                </form>
                <Panel title="Preview" className="lg:sticky lg:top-4" bodyClassName="justify-items-center gap-5 bg-muted/30">
                    {loading ? <PhonePreviewSkeleton /> : whatsapp && <PhonePreview channel="whatsapp" body={form.body} footer={form.footer || undefined} buttons={form.buttons} senderName="Your business"
                        templateStatus={status ? STATUS_LABELS[status] : "Not submitted"} />}
                    {!loading && form.channel !== "whatsapp" && <PhonePreview channel="sms" body={(form.channel === "both" && form.smsBody ? form.smsBody : form.body) + (form.footer ? `\n${form.footer}` : "")} senderName="Your business" />}
                </Panel>
            </div>
            {template && <ConfirmDialog open={archiving} onOpenChange={setArchiving} title="Archive this template?" destructive confirmLabel="Archive" pendingLabel="Archiving…"
                consequence="It disappears from pickers. Campaigns that already used it keep their history."
                onConfirm={async () => { await run(() => archive({ businessId, templateId: template._id })); router.push("/dashboard/templates") }} />}
            {loading && <span role="status" className="sr-only">Loading template…</span>}
        </PageBody>
    )
}
