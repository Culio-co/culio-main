"use client"

import Link from "next/link"
import { useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { BackLink, ButtonSkeleton, ConfirmDialog, EmptyState, PageBody, PageHeader, RelativeTime, StatusBadge, useRunAction, useUpgradeGate, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { LinkButton, Panel } from "@/components/dashboard/messaging/form"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { CodeBlock, CodeBlockSkeleton } from "./shared"
import { WebhooksPanel } from "./webhooks-panel"
import { IntegrationIcon } from "./integrations-list"
import { IconCircleCheck } from "@tabler/icons-react"

function formSnippet(endpoint: string, honeypot: string) {
    return `<form id="culio-form">
  <input name="name" placeholder="Your name" required>
  <input name="phone" type="tel" placeholder="Phone number" required>
  <input name="email" type="email" placeholder="Email (optional)">
  <textarea name="message" placeholder="How can we help?"></textarea>
  <label><input type="checkbox" name="consent"> Send me offers and updates on WhatsApp or SMS</label>
  <!-- Leave this hidden field in place: it filters out spam bots. -->
  <input name="${honeypot}" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">
  <button type="submit">Send</button>
  <p id="culio-form-status" role="status"></p>
</form>
<script>
  document.getElementById("culio-form").addEventListener("submit", async function (event) {
    event.preventDefault();
    var form = event.target;
    var data = Object.fromEntries(new FormData(form));
    data.consent = form.elements.consent.checked;
    var status = document.getElementById("culio-form-status");
    var response = await fetch("${endpoint}", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data)
    });
    status.textContent = response.ok || response.status === 409
      ? "Thanks! We'll be in touch shortly."
      : "Something went wrong. Please check your phone number and try again.";
    if (response.ok) form.reset();
  });
</script>`
}

function WebsiteForm() {
    const run = useRunAction()
    const upgrade = useUpgradeGate()
    const { businessId } = useWorkspace()
    const data = useWorkspaceQuery(api.integrations.queries.websiteForm, {})
    const connect = useMutation(api.integrations.mutations.connectWebsiteForm)
    const disconnect = useMutation(api.integrations.mutations.disconnectWebsiteForm)
    const [confirm, setConfirm] = useState<"rotate" | "disconnect" | null>(null)
    // Shaped like the connected form, the state a business stays in once it has set the form up.
    if (!data) return (
        <>
            <span role="status" className="sr-only">Loading the website form…</span>
            <Panel title="Your form" description="Paste this into your website. Style it to match your site; keep the field names."
                actions={<Skeleton className="h-5.5 w-20 rounded-md" />}>
                <CodeBlockSkeleton label="HTML snippet" lines={formSnippet("", "").split("\n").length} />
            </Panel>
        </>
    )
    if (data.locked && !data.connected) {
        return <EmptyState title="The website form is on the Pro plan" body="Upgrade to turn website enquiries into leads in your Inbox." actions={<Button size="md" onClick={() => upgrade({ message: "The website form requires a different plan." })}>Upgrade</Button>} />
    }
    if (!data.connected) {
        return (
            <Panel title="Connect your website form" description="New submissions become leads in your Inbox within seconds, with the message, contact details and marketing consent.">
                <div><Button size="md" onClick={() => run(() => connect({ businessId }))}>Create my form</Button></div>
            </Panel>
        )
    }
    return (
        <>
            <Panel title="Your form" description="Paste this into your website. Style it to match your site; keep the field names."
                actions={<div className="flex items-center gap-2"><StatusBadge status="connected" />{data.lastActivityAt && <span className="text-xs text-muted-foreground">Last lead <RelativeTime at={data.lastActivityAt} /></span>}</div>}>
                {data.endpoint ? <CodeBlock label="HTML snippet" code={formSnippet(data.endpoint, data.honeypotField)} /> : <p className="text-sm text-muted-foreground">The form address isn&apos;t available on this server yet.</p>}
            </Panel>
            <Panel title="Zapier, Make or your own code" description="Send a POST request with JSON or form fields to this address.">
                {data.endpoint && <CodeBlock label="Endpoint" code={data.endpoint} />}
                <CodeBlock label="Fields" code={`{
  "name": "Ama Mensah",          // required
  "phone": "+233 24 123 4567",   // required
  "email": "ama@example.com",    // optional
  "message": "Do you have space on Saturday?",
  "consent": true,               // marketing consent: only true counts
  "source": "spring-landing-page" // optional, shown on the contact
}`} />
                <p className="text-xs text-muted-foreground">Limits: 30 submissions a minute, 16 KB per request. Repeating the exact same submission within 10 minutes returns 409.</p>
            </Panel>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-card p-3">
                <Button size="md" variant="outline" onClick={() => setConfirm("rotate")}>Issue a new form address</Button>
                <Button size="md" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirm("disconnect")}>Disconnect</Button>
            </div>
            <ConfirmDialog open={confirm === "rotate"} onOpenChange={open => { if (!open) setConfirm(null) }} title="Issue a new form address?"
                consequence="The current snippet stops working straight away. Update your website with the new one." confirmLabel="Issue new address" pendingLabel="Issuing…"
                onConfirm={async () => { const key = await run(() => connect({ businessId, rotate: true })); if (key) toast.success("New address ready") }} />
            <ConfirmDialog open={confirm === "disconnect"} onOpenChange={open => { if (!open) setConfirm(null) }} destructive title="Disconnect the website form?"
                consequence="Submissions from your website will be rejected until you create a new form." confirmLabel="Disconnect" pendingLabel="Disconnecting…"
                onConfirm={async () => { await run(() => disconnect({ businessId })) }} />
        </>
    )
}

function Webhooks() {
    const data = useWorkspaceQuery(api.integrations.queries.apiSettings, {})
    const upgrade = useUpgradeGate()
    return (
        <>
            {data?.locked && <EmptyState title="Webhooks are on the Pro plan" body="Upgrade to send Culio events to Zapier and your other tools." actions={<Button size="md" onClick={() => upgrade({ message: "Webhooks require a different plan." })}>Upgrade</Button>} />}
            <WebhooksPanel endpoints={data?.endpoints} events={data?.events ?? []} locked={data?.locked ?? true} />
            <Panel title="Sending leads into Culio" description="Use the website form address as the URL of a Zapier “Webhooks by Zapier → POST” step.">
                <div><LinkButton variant="outline" href="/dashboard/integrations/website_form">Open the website form</LinkButton></div>
            </Panel>
            <p className="text-sm text-muted-foreground">Need the API? <Link className="font-medium text-foreground underline underline-offset-4 hover:text-primary" href="/dashboard/settings/api">Create an API key</Link>.</p>
        </>
    )
}

const COPY: Record<string, { title: string; description: string }> = {
    website_form: { title: "Website form", description: "Turn website enquiries into leads in your Inbox." },
    zapier_webhook: { title: "Zapier or webhooks", description: "Send leads, replies and conversions to your other tools, and bring leads in from them." },
    instagram: { title: "Instagram", description: "A tracked chat link for your bio and stories: every lead it brings shows “Instagram” as the source." },
    google_business: { title: "Google Business Profile", description: "A tracked chat link for your Google listing, so you can see how many leads it brings." },
    meta_ads: { title: "Meta ads", description: "Click-to-WhatsApp ads are recognised automatically: leads from an ad get the source “Ads”." },
    booking: { title: "Booking tools", description: "Sync appointments and send reminders automatically." },
    pos: { title: "POS systems", description: "Record visits and sales as conversions automatically." },
    shopify: { title: "Shopify", description: "Follow up on orders and abandoned carts." },
    calendar: { title: "Calendars", description: "Remind customers about appointments from your calendar." },
    hubspot: { title: "HubSpot", description: "Keep contacts in sync with your CRM." },
    stripe: { title: "Stripe", description: "Record payments as conversions." },
}

const COMING_SOON_BODY = "We're working on this integration. Tell us you want it and we'll let you know when it's ready."

/** `/dashboard/integrations/[key]` setup screens (§7.10). */
export function IntegrationDetail({ integrationKey }: { integrationKey: string }) {
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const cards = useWorkspaceQuery(api.integrations.queries.cards, {})
    const notifyMe = useMutation(api.integrations.mutations.notifyMe)
    const card = cards?.find(item => item.key === integrationKey)
    const copy = COPY[integrationKey] ?? { title: card?.name ?? "Integration", description: card?.benefit ?? "" }
    const manage = can("integrations.manage")
    const breadcrumb = <BackLink href="/dashboard/integrations">Integrations</BackLink>

    let body: React.ReactNode = null
    if (integrationKey === "csv_import") {
        body = <Panel title="Import contacts"><div><LinkButton href={deepLinks.importContacts}>Open the import</LinkButton></div></Panel>
    } else if (!manage && (integrationKey === "website_form" || integrationKey === "zapier_webhook")) {
        body = <EmptyState title="Ask an owner or admin" body="Only owners and admins can set up this integration." />
    } else if (integrationKey === "website_form") body = <WebsiteForm />
    else if (integrationKey === "zapier_webhook") body = <Webhooks />
    else if (integrationKey === "instagram" || integrationKey === "google_business") {
        body = (
            <Panel title="Create a tracked link" description={integrationKey === "instagram" ? "Put the link in your bio or a story. It opens a chat with your business with a message ready to send." : "Add the link to your Google Business Profile as your chat or booking link."}>
                {card?.detail && <p className="w-fit rounded-lg bg-muted/60 px-3 py-1.5 text-sm">{card.detail} active.</p>}
                <div className="flex flex-wrap gap-2">
                    <LinkButton href={`/dashboard/channels/qr?new=1&kind=${integrationKey}`}>Create a link</LinkButton>
                    <LinkButton variant="outline" href="/dashboard/channels/qr">See all links</LinkButton>
                </div>
            </Panel>
        )
    } else if (integrationKey === "meta_ads") {
        body = (
            <Panel title="How it works" description="When someone messages you from a Click-to-WhatsApp ad, Meta tells Culio which ad it was.">
                <ul className="grid divide-y divide-edge text-sm">
                    <li className="flex gap-2.5 pb-3"><IconCircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />The new contact&apos;s source is set to “Ads”, so Analytics shows how many leads and sales ads bring.</li>
                    <li className="flex gap-2.5 pt-3"><IconCircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />It works with a connected WhatsApp Business number. The demo channel can&apos;t receive ad traffic.</li>
                </ul>
                <div><LinkButton variant="outline" href={deepLinks.whatsapp}>WhatsApp channel</LinkButton></div>
            </Panel>
        )
    } else if (!cards) {
        // Every other known integration is still to come; only its Notify me state waits on the query.
        if (integrationKey in COPY) body = <EmptyState title="Coming soon" body={COMING_SOON_BODY} actions={<ButtonSkeleton className="w-28" />} />
    } else if (card?.comingSoon) {
        body = (
            <EmptyState title="Coming soon" body={COMING_SOON_BODY}
                actions={<Button size="md" variant="outline" onClick={() => run(() => notifyMe({ businessId, key: integrationKey, interested: !card.interested }))}>{card.interested ? "We'll let you know" : "Notify me"}</Button>} />
        )
    }

    return (
        <PageBody>
            <PageHeader title={<span className="flex items-center gap-2.5"><IntegrationIcon integrationKey={integrationKey} className="size-8 [&>svg]:size-4" />{copy.title}</span>} description={copy.description} breadcrumb={breadcrumb} />
            {body}
        </PageBody>
    )
}
