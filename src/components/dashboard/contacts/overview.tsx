"use client"

import { useState } from "react"
import Link from "next/link"
import { IconArrowLeft, IconCalendarPlus, IconMessage, IconSpeakerphone } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import {
  LifecycleBadge,
  ListSkeleton,
  PageBody,
  PageHeader,
  useWorkspace,
  useWorkspaceQuery,
} from "@/components/dashboard/kit"
import { Button, buttonVariants } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { ProfileDetails } from "./profile-details"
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
  const back = (
    <Link
      href="/dashboard/contacts"
      className="mb-3 inline-flex items-center gap-2 text-sm hover:underline"
    >
      <IconArrowLeft className="size-4" aria-hidden /> Contacts
    </Link>
  )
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
        <PageHeader title="Contact" breadcrumb={back} />
        <ListSkeleton label="Loading contact…" />
      </PageBody>
    )
  const { contact } = profile
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(" ") || contact.phone
  const owner = options?.members.find((member) => member.userId === contact.ownerUserId)?.name

  return (
    <PageBody>
      <div className="grid gap-3">
        <PageHeader
          title={name}
          breadcrumb={back}
          description={name !== contact.phone ? contact.phone : undefined}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {can("inbox.manage") && (
                <Link
                  href={
                    profile.conversationId
                      ? deepLinks.conversation(profile.conversationId)
                      : deepLinks.message(contactId)
                  }
                  className={buttonVariants()}
                >
                  <IconMessage className="size-4" aria-hidden /> Message contact
                </Link>
              )}
              {can("campaigns.manage") && (
                <Link
                  href={deepLinks.campaign({ contactIds: [contactId] })}
                  className={buttonVariants({ variant: "outline" })}
                >
                  <IconSpeakerphone className="size-4" aria-hidden /> Add to campaign
                </Link>
              )}
              {can("contacts.edit") && (
                <Button variant="outline" onClick={() => setScheduling(true)}>
                  <IconCalendarPlus aria-hidden /> Schedule follow-up
                </Button>
              )}
            </div>
          }
        />
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <LifecycleBadge status={contact.lifecycleStage} />
          {contact.isSample && <span className="text-muted-foreground">Sample contact</span>}
          <span className="text-muted-foreground">
            Owner · {owner ?? (contact.ownerUserId ? "Inactive member" : "Unassigned")}
          </span>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))} className="min-w-0 gap-4">
        <div className="overflow-x-auto border-b">
          <TabsList variant="line" aria-label="Contact profile">
            {tabs.map((item) => (
              <TabsTrigger key={item.id} value={item.id} className="px-3 text-sm">
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="overview">
          <ProfileDetails profile={profile} options={options} settings={settings} />
        </TabsContent>
        {can("inbox.manage") && (
          <TabsContent value="conversation">
            <Conversation profile={profile} />
          </TabsContent>
        )}
        <TabsContent value="campaigns">
          <History profile={profile} type="campaigns" />
        </TabsContent>
        <TabsContent value="automations">
          <History profile={profile} type="automations" />
        </TabsContent>
        <TabsContent value="notes">
          <NotesAndTasks
            profile={profile}
            members={options?.members ?? []}
            onSchedule={() => setScheduling(true)}
          />
        </TabsContent>
        <TabsContent value="activity">
          <Activity contactId={contactId} />
        </TabsContent>
      </Tabs>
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
