"use client"

import Link from "next/link"
import { LoadSampleData, SampleWorkspace } from "./sample-data"
import { useConvexAuth, useMutation } from "convex/react"
import { useEffect, useState } from "react"
import { IconCircleCheck, IconCircle } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import { EmptyState, PageBody, PageHeader, SystemBanner } from "../kit/presentation"
import { useWorkspace, useRunAction, useWorkspaceQuery } from "../kit/workspace"
import { api } from "../../../../convex/_generated/api"
import { deepLinks } from "@/lib/dashboard/deep-links"
import type { Permission } from "../../../../convex/core/permissions"

const steps = [
  ["profile", "Complete your business profile", "/dashboard/settings/business", "settings.manage"],
  ["channel", "Connect a live channel", deepLinks.whatsapp, "channels.manage"],
  ["contacts", "Import contacts", deepLinks.importContacts, "contacts.edit"],
  ["launch", "Launch your first campaign or automation", deepLinks.campaign(), "campaigns.manage"],
  ["team", "Invite a team member", deepLinks.invite, "team.manage"],
  ["review", "Add a review request automation", deepLinks.automation("review_request"), "automations.manage"],
] as const satisfies ReadonlyArray<readonly [string, string, string, Permission]>
export function Home() {
  const { business, businessId, member, can, now } = useWorkspace()
  const setup = useWorkspaceQuery(api.home.queries.setup, {})
  const welcome = useMutation(api.home.mutations.acknowledgeWelcome)
  const dismiss = useMutation(api.home.mutations.dismissSetup)
  const run = useRunAction()
  const { isAuthenticated } = useConvexAuth()
  const [showWelcome, setShowWelcome] = useState(!business.welcomeSeenAt && can("settings.manage"))
  useEffect(() => {
    if (isAuthenticated && showWelcome && !business.welcomeSeenAt) void run(() => welcome({ businessId }))
  }, [isAuthenticated, showWelcome, business.welcomeSeenAt, businessId, run, welcome])
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: business.timezone, hour: "2-digit", hourCycle: "h23" }).format(
      now,
    ),
  )
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
  const showSetup = !business.setupDismissedAt && (!setup || !Object.values(setup).every(Boolean))
  return (
    <PageBody>
      <PageHeader title={greeting + ", " + member.name.split(" ")[0]} description={business.name} />
      {showWelcome && (
        <SystemBanner>
          Your first Culio workflow is ready. Track replies and enquiries here.{" "}
          <button className="ml-2 underline" onClick={() => setShowWelcome(false)}>
            Got it
          </button>
        </SystemBanner>
      )}
      {business.sampleDataLoaded ? <SampleWorkspace /> : (
        <EmptyState
          title="Your growth dashboard is ready"
          body="Connect WhatsApp, import contacts, or launch a starter campaign to see results here."
          actions={
            <>
              {showSetup && (
                <Button variant="bevel" nativeButton={false} render={<a href="#setup" />}>
                  Continue setup
                </Button>
              )}
              {can("contacts.edit") && (
                <Link className="self-center underline" href={deepLinks.importContacts}>
                  Import contacts
                </Link>
              )}
              {can("channels.manage") && (
                <Link className="self-center underline" href={deepLinks.whatsapp}>
                  Connect WhatsApp
                </Link>
              )}
              <LoadSampleData />
            </>
          }
        />
      )}
      {showSetup && (
        <section id="setup" className="rounded-xl border bg-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Setup checklist</h2>
            {can("settings.manage") && (
              <Button variant="ghost" onClick={() => run(() => dismiss({ businessId }))}>
                Dismiss
              </Button>
            )}
          </div>
          {!setup ? (
            <p role="status">Loading checklist…</p>
          ) : (
            <ul className="divide-y">
              {steps.map(([key, label, href, permission]) => {
                const done = setup[key]
                const Icon = done ? IconCircleCheck : IconCircle
                return (
                  <li key={key} className="flex items-center gap-3 py-3">
                    <Icon size={18} aria-label={done ? "Complete" : "Incomplete"} />
                    {can(permission) && !done ? (
                      <Link className="underline-offset-4 hover:underline" href={href}>
                        {label}
                      </Link>
                    ) : (
                      label
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </PageBody>
  )
}
