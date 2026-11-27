"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { PageHeader, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { AssignmentSettings } from "@/components/dashboard/inbox/assignment-settings"
import { field, SaveForm, selectClass, TextField, Toggle } from "./forms"

export function MessagingSettings() {
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.workspace.settings.get, {})
  if (!data) return <ListSkeleton label="Loading messaging preferences…" />
  return <MessagingForm key={businessId} data={data.settings.messaging} />
}

type Settings = NonNullable<ReturnType<typeof useWorkspaceQuery<typeof api.workspace.settings.get>>>["settings"]["messaging"]

function MessagingForm({ data }: { data: Settings }) {
  const { businessId } = useWorkspace()
  const update = useMutation(api.workspace.settings.updateMessagingSettings)
  return <div className="space-y-4">
    <PageHeader title="Messaging preferences" />
    <SaveForm save={form => update({
      businessId, sendWindowStart: field(form, "start"), sendWindowEnd: field(form, "end"),
      timezoneMode: field(form, "timezone") === "contact" ? "contact" : "business",
      language: field(form, "language"), defaultOptOutText: field(form, "optOut"),
      followUpSlaMinutes: Number(form.get("sla")), quietHoursEnabled: form.has("quiet"),
      requireCampaignApproval: form.has("approval"), pauseAutomationOnAgentReply: form.has("pause"),
    })}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Send window starts" name="start" type="time" defaultValue={data.sendWindowStart} required />
        <TextField label="Send window ends" name="end" type="time" defaultValue={data.sendWindowEnd} required />
        <label className="grid gap-1.5 text-sm font-medium">Time zone handling
          <select name="timezone" className={selectClass} defaultValue={data.timezoneMode}>
            <option value="business">Business time zone</option><option value="contact">Contact time zone when available</option>
          </select>
        </label>
        <TextField label="Language code" name="language" defaultValue={data.language} required placeholder="en" />
        <TextField label="Default opt-out text" name="optOut" defaultValue={data.defaultOptOutText} maxLength={160} required />
        <TextField label="Follow-up SLA in minutes" name="sla" type="number" min={5} max={10080} defaultValue={data.followUpSlaMinutes} required />
      </div>
      <Toggle label="Enable quiet hours" name="quiet" checked={data.quietHoursEnabled} />
      <Toggle label="Require campaign approval" name="approval" checked={data.requireCampaignApproval} />
      <Toggle label="Pause automations when an agent replies" name="pause" checked={data.pauseAutomationOnAgentReply} />
    </SaveForm>
    <AssignmentSettings embedded />
  </div>
}
