"use client"

import Link from "next/link"
import { IconArrowLeft } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import {
  ConsentBadge,
  LifecycleBadge,
  PageBody,
  PageHeader,
  RelativeTime,
  TagChip,
  useWorkspacePaginatedQuery,
  useWorkspaceQuery,
} from "@/components/dashboard/kit"
import { buttonVariants } from "@/components/ui/button"
import { deepLinks } from "@/lib/dashboard/deep-links"

export function ContactOverview({ contactId }: { contactId: Id<"contacts"> }) {
  const profile = useWorkspaceQuery(api.contacts.queries.get, { contactId })
  const activity = useWorkspacePaginatedQuery(api.contacts.queries.timeline, { contactId }, 10)
  const back = (
    <Link
      href="/dashboard/contacts"
      className="mb-3 inline-flex items-center gap-2 text-sm hover:underline"
    >
      <IconArrowLeft size={16} aria-hidden /> Contacts
    </Link>
  )
  if (!profile)
    return (
      <PageBody>
        <PageHeader title="Contact" breadcrumb={back} />
        <p role="status">Loading contact…</p>
      </PageBody>
    )
  const { contact, tags, notes } = profile
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(" ") || contact.phone

  return (
    <PageBody>
      <PageHeader
        title={name}
        breadcrumb={back}
        description={contact.phone}
        actions={
          <Link
            href={
              profile.conversationId
                ? deepLinks.conversation(profile.conversationId)
                : deepLinks.message(contactId)
            }
            className={buttonVariants()}
          >
            Open in Inbox
          </Link>
        }
      />
      <section className="grid gap-4 rounded-lg border bg-card p-4">
        <h2 className="text-lg font-semibold">Contact details</h2>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="mb-1 text-muted-foreground">Email</dt>
            <dd className="break-all">{contact.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="mb-1 text-muted-foreground">Consent</dt>
            <dd>
              <ConsentBadge status={contact.consent.status} />
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-muted-foreground">Lifecycle stage</dt>
            <dd>
              <LifecycleBadge status={contact.lifecycleStage} />
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-muted-foreground">Preferred service</dt>
            <dd>{contact.preferredService ?? "—"}</dd>
          </div>
        </dl>
        {!!tags.length && (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <TagChip key={tag._id} label={tag.name} />
            ))}
          </div>
        )}
      </section>
      <section className="grid gap-3 rounded-lg border bg-card p-4">
        <h2 className="text-lg font-semibold">Recent activity</h2>
        {activity.results.length ? (
          <ul className="grid divide-y text-sm">
            {activity.results.map((event) => (
              <li key={event._id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{event.summary}</span>
                <RelativeTime at={event.at} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {activity.status === "LoadingFirstPage" ? "Loading activity…" : "No activity yet."}
          </p>
        )}
      </section>
      {!!notes.length && (
        <section className="grid gap-3 rounded-lg border bg-card p-4">
          <h2 className="text-lg font-semibold">Notes</h2>
          <ul className="grid gap-3 text-sm">
            {notes.map((note) => (
              <li key={note._id} className="whitespace-pre-wrap">
                {note.body}
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageBody>
  )
}
