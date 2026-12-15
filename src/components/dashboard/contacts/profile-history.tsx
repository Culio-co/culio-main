"use client"

import Link from "next/link"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import {
  LineSkeleton,
  RowsSkeleton,
  RelativeTime,
  StatusBadge,
  useWorkspace,
  useWorkspacePaginatedQuery,
  useWorkspaceQuery,
} from "@/components/dashboard/kit"
import { MessageBubble } from "@/components/dashboard/messaging"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { Panel, type Profile } from "./profile-details"

export function Conversation({ profile }: { profile: Profile }) {
  const { business, can } = useWorkspace()
  const { results, status, loadMore } = useWorkspacePaginatedQuery(
    api.contacts.profile.messages,
    profile.conversationId && can("inbox.manage") ? { contactId: profile.contact._id } : "skip",
    25,
  )
  return (
    <Panel
      title="Conversation"
      action={
        profile.conversationId &&
        can("inbox.manage") && (
          <Link
            className={buttonVariants({ size: "md", variant: "outline" })}
            href={deepLinks.conversation(profile.conversationId)}
          >
            Open in Inbox
          </Link>
        )
      }
    >
      {!profile.conversationId ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">No conversation yet.</p>
          {can("inbox.manage") && <Link className={buttonVariants({ size: "md", variant: "outline" })} href={deepLinks.message(profile.contact._id)}>Start a conversation</Link>}
        </div>
      ) : status === "LoadingFirstPage" ? (
        <ol className="grid gap-3">
          <RowsSkeleton label="Loading messages…" as="li" rows={4} className="grid">
            {(index) => <Skeleton aria-hidden className={cn("h-15 rounded-2xl", ["w-1/2", "ml-auto w-2/5", "w-3/5", "ml-auto w-1/3"][index])} />}
          </RowsSkeleton>
        </ol>
      ) : results.length ? (
        <div className="grid gap-4">
          {(status === "CanLoadMore" || status === "LoadingMore") && (
            <Button size="md"
              className="justify-self-center"
              variant="outline"
              disabled={status === "LoadingMore"}
              onClick={() => loadMore(25)}
            >
              Load older messages
            </Button>
          )}
          <ol className="grid gap-3">
            {[...results].reverse().map((message) => (
              <li key={message._id} data-defer-row={results.length > 25 ? true : undefined}>
                <MessageBubble message={message} timeZone={business.timezone} />
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No messages yet.</p>
      )}
    </Panel>
  )
}

export function History({ profile, type }: { profile: Profile; type: "campaigns" | "automations" }) {
  const { can } = useWorkspace()
  const labels = useWorkspaceQuery(api.contacts.profile.historyLabels, {
    contactId: profile.contact._id,
  })
  const names = new Map(labels?.[type].map((entry) => [entry.id, entry.name]))
  const rows = (
    type === "campaigns"
      ? profile.campaignHistory.map((row) => ({
          id: row._id,
          source: row.campaignId,
          status: row.status,
          at: row.updatedAt,
          detail: row.channel === "whatsapp" ? "WhatsApp" : row.channel === "sms" ? "SMS" : undefined,
        }))
      : profile.automationHistory.map((row) => ({
          id: row._id,
          source: row.automationId,
          status: row.status,
          at: row.startedAt,
          detail: row.isTest ? "Test run" : undefined,
        }))
  ).sort((a, b) => b.at - a.at)
  return (
    <Panel title={type === "campaigns" ? "Campaign history" : "Automation history"}>
      {rows.length ? (
        <ul className="divide-y">
          {rows.map((row) => {
            const name = names.get(row.source) ?? (type === "campaigns" ? "Campaign" : "Automation")
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div className="grid gap-1">
                  {names.has(row.source) &&
                  can(type === "campaigns" ? "campaigns.manage" : "automations.manage") ? (
                    <Link
                      className="font-medium hover:underline"
                      href={`/dashboard/${type}/${row.source}`}
                    >
                      {name}
                    </Link>
                  ) : (
                    <span className="font-medium">{name}</span>
                  )}
                  {row.detail && <span className="text-xs text-muted-foreground">{row.detail}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={row.status} />
                  <RelativeTime at={row.at} />
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {type === "campaigns"
            ? "This contact hasn’t been added to a campaign."
            : "No automation runs for this contact yet."}
        </p>
      )}
    </Panel>
  )
}

export function Activity({ contactId }: { contactId: Id<"contacts"> }) {
  const { results, status, loadMore } = useWorkspacePaginatedQuery(
    api.contacts.queries.timeline,
    { contactId },
    25,
  )
  return (
    <Panel title="Activity">
      {results.length ? (
        <ul className="ml-1.5 grid border-l border-edge text-sm">
          {results.map((event) => (
            <li key={event._id} data-defer-row={results.length > 25 ? true : undefined} className="relative flex flex-wrap justify-between gap-2 py-3 pl-5 before:absolute before:top-4.5 before:-left-[5.5px] before:size-2.5 before:rounded-full before:border-2 before:border-primary before:bg-card">
              <span>{event.summary}</span>
              <span className="text-muted-foreground">
                <RelativeTime at={event.at} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        status === "LoadingFirstPage" ? (
          <ul className="ml-1.5 grid border-l border-edge text-sm">
            <RowsSkeleton label="Loading activity…" as="li" rows={4} className="relative flex flex-wrap justify-between gap-2 py-3 pl-5 before:absolute before:top-4.5 before:-left-[5.5px] before:size-2.5 before:rounded-full before:border-2 before:border-muted before:bg-card">
              {(index) => <><LineSkeleton bar={["w-56", "w-44", "w-64", "w-48"][index]} /><LineSkeleton bar="w-16" /></>}
            </RowsSkeleton>
          </ul>
        )
          : <p role="status" className="text-sm text-muted-foreground">No activity yet.</p>
      )}
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <Button size="md"
          className="w-fit"
          variant="outline"
          disabled={status === "LoadingMore"}
          onClick={() => loadMore(25)}
        >
          Load more activity
        </Button>
      )}
    </Panel>
  )
}
