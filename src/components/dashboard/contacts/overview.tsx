"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { IconCalendarPlus, IconMessage, IconSpeakerphone } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import {
  Avatar,
  BackLink,
  LifecycleBadge,
  LineSkeleton,
  loadingFormClassName,
  PageBody,
  PageHeader,
  Pill,
  tabClassName,
  TabIndicator,
  tabListClassName,
  useWorkspace,
  useWorkspaceQuery,
} from "@/components/dashboard/kit"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { ProfileDetails, ProfileDetailsSkeleton } from "./profile-details"
import { Activity, Conversation, History } from "./profile-history"
import { NotesAndTasks, ScheduleFollowUp } from "./profile-tasks"

export function ContactOverview({ contactId }: { contactId: Id<"contacts"> }) {
  const { businessId } = useWorkspace()
  return <WorkspaceContact key={`${businessId}:${contactId}`} contactId={contactId} />
}

function WorkspaceContact({ contactId }: { contactId: Id<"contacts"> }) {
  const { can } = useWorkspace()
  const profile = useWorkspaceQuery(api.contacts.queries.get, { contactId })
  const options = useWorkspaceQuery(api.contacts.queries.filterOptions, {})
  const settings = useWorkspaceQuery(api.contacts.profile.settings, {})
  const [tab, setTab] = useState("overview")
  const [scheduling, setScheduling] = useState(false)
  const back = <BackLink href="/dashboard/contacts">Contacts</BackLink>
  const tabs = [
    { id: "overview", label: "Overview" },
    ...(can("inbox.manage") ? [{ id: "conversation", label: "Conversation" }] : []),
    { id: "campaigns", label: "Campaigns" },
    { id: "automations", label: "Automations" },
    { id: "notes", label: "Notes and tasks" },
    { id: "activity", label: "Activity" },
  ]

  if (!profile)
    return (
      <PageBody>
        <PageHeader
          title="Customer profile"
          breadcrumb={back}
          actions={
            <span className={cn("flex flex-wrap items-center gap-2", loadingFormClassName)} inert>
              {can("campaigns.manage") && <Button size="md" variant="outline"><IconSpeakerphone className="size-4" aria-hidden /> Add to campaign</Button>}
              {can("contacts.edit") && <Button size="md" variant="outline"><IconCalendarPlus aria-hidden /> Schedule follow-up</Button>}
              {can("inbox.manage") && <Button size="md"><IconMessage className="size-4" aria-hidden /> Message contact</Button>}
            </span>
          }
        />
        <section aria-hidden className="overflow-hidden rounded-2xl border border-edge bg-card">
          <div className="h-20 bg-linear-to-r from-orange-200 via-primary/70 to-orange-300 dark:from-orange-950 dark:via-primary/50 dark:to-orange-900" />
          <div className="flex flex-wrap items-end justify-between gap-4 px-4 pb-4 sm:px-5">
            <div className="flex min-w-0 items-end gap-3">
              <span className="-mt-8 inline-flex rounded-full bg-card p-1"><Skeleton className="size-16 rounded-full" /></span>
              <div className="min-w-0 pb-0.5">
                <LineSkeleton className="text-lg leading-tight" bar="w-40" />
                <LineSkeleton className="mt-0.5 text-sm" bar="w-24" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Skeleton className="h-5.5 w-16 rounded-md" />
              <LineSkeleton bar="w-32" />
            </div>
          </div>
        </section>
        <div className="grid min-w-0 gap-4">
          <div aria-hidden className={tabListClassName} inert>
            <TabIndicator />
            {tabs.map(item => <span key={item.id} aria-selected={item.id === "overview"} className={tabClassName}>{item.label}</span>)}
          </div>
          <ProfileDetailsSkeleton />
        </div>
        <span role="status" className="sr-only">Loading contact…</span>
      </PageBody>
    )
  const { contact } = profile
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(" ") || contact.phone
  const owner = options?.members.find((member) => member.userId === contact.ownerUserId)?.name

  const panels: Record<string, ReactNode> = {
    overview: <ProfileDetails profile={profile} options={options} settings={settings} />,
    conversation: <Conversation profile={profile} />,
    campaigns: <History profile={profile} type="campaigns" />,
    automations: <History profile={profile} type="automations" />,
    notes: <NotesAndTasks profile={profile} members={options?.members ?? []} onSchedule={() => setScheduling(true)} />,
    activity: <Activity contactId={contactId} />,
  }

  return (
    <PageBody>
      <PageHeader
        title="Customer profile"
        breadcrumb={back}
        actions={
          <>
            {can("campaigns.manage") && (
              <Link
                href={deepLinks.campaign({ contactIds: [contactId] })}
                className={buttonVariants({ size: "md", variant: "outline" })}
              >
                <IconSpeakerphone className="size-4" aria-hidden /> Add to campaign
              </Link>
            )}
            {can("contacts.edit") && (
              <Button size="md" variant="outline" onClick={() => setScheduling(true)}>
                <IconCalendarPlus aria-hidden /> Schedule follow-up
              </Button>
            )}
            {can("inbox.manage") && (
              <Link
                href={
                  profile.conversationId
                    ? deepLinks.conversation(profile.conversationId)
                    : deepLinks.message(contactId)
                }
                className={buttonVariants({ size: "md" })}
              >
                <IconMessage className="size-4" aria-hidden /> Message contact
              </Link>
            )}
          </>
        }
      />

      <section aria-label="Contact summary" className="overflow-hidden rounded-2xl border border-edge bg-card">
        <div aria-hidden className="h-20 bg-linear-to-r from-orange-200 via-primary/70 to-orange-300 dark:from-orange-950 dark:via-primary/50 dark:to-orange-900" />
        <div className="flex flex-wrap items-end justify-between gap-4 px-4 pb-4 sm:px-5">
          <div className="flex min-w-0 items-end gap-3">
            <span className="-mt-8 inline-flex rounded-full bg-card p-1 [&>*]:size-16!">
              <Avatar name={name} />
            </span>
            <div className="min-w-0 pb-0.5 wrap-anywhere">
              <h2 className="text-lg leading-tight font-semibold tracking-tight">{name}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                {name !== contact.phone ? contact.phone : "No name saved"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <LifecycleBadge status={contact.lifecycleStage} />
            {contact.isSample && <Pill>Sample contact</Pill>}
            <span className="text-muted-foreground">
              Owner · {owner ?? (contact.ownerUserId ? "Inactive member" : "Unassigned")}
            </span>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 gap-4">
        <div role="tablist" aria-label="Contact profile" className={tabListClassName}>
          <TabIndicator />
          {tabs.map((item) => (
            <button key={item.id} type="button" role="tab" id={`contact-tab-${item.id}`} aria-controls={`contact-panel-${item.id}`}
              aria-selected={tab === item.id} tabIndex={tab === item.id ? 0 : -1} className={tabClassName}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
                const index = tabs.findIndex(({ id }) => id === tab)
                const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]
                setTab(next.id)
                document.getElementById(`contact-tab-${next.id}`)?.focus()
              }}>
              {item.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`contact-panel-${tab}`} aria-labelledby={`contact-tab-${tab}`} className="min-w-0">
          {panels[tab]}
        </div>
      </div>
      {scheduling && can("contacts.edit") && (
        <ScheduleFollowUp
          profile={profile}
          members={options?.members ?? []}
          onClose={() => setScheduling(false)}
        />
      )}
    </PageBody>
  )
}
