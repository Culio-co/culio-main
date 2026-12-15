"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  BranchPicker,
  ChannelFilter,
  ConfirmDialog,
  ContactPicker,
  DateRangePicker,
  FilterBar,
  FilterChips,
  MemberPicker,
  StepWizard,
  TagPicker,
} from "./controls"
import {
  Avatar,
  ChannelIcon,
  ChartCard,
  ConsentBadge,
  EmptyState,
  LifecycleBadge,
  Money,
  PageBody,
  PageHeader,
  PageTabs,
  RelativeTime,
  StatCard,
  SystemBanner,
  TagChip,
  UsageBanner,
} from "./presentation"
import { DataTable } from "./data-table"

const options = [{ value: "sample", label: "Sample item" }]
const columns = [{ accessorKey: "label", header: "Name" }]
export function KitPreview() {
  const [value, setValue] = useState("")
  const [confirm, setConfirm] = useState(false)
  const [result, setResult] = useState("")
  return (
    <PageBody>
      <PageHeader title="Dashboard kit" description="Development preview" />
      <PageTabs
        tabs={[
          { href: "#controls", label: "Controls" },
          { href: "#table", label: "Table" },
        ]}
        active="#controls"
      />
      <FilterBar>
        <DateRangePicker />
        <ChannelFilter />
      </FilterBar>
      <FilterChips names={["range", "channel"]} />
      <div id="controls" className="flex flex-wrap gap-4">
        {[MemberPicker, BranchPicker, ContactPicker, TagPicker].map((Picker) => (
          <Picker key={Picker.name} options={options} value={value} onChange={setValue} />
        ))}
      </div>
      <StatCard label="Contacts" value={7} comparison="New" />
      <ChartCard title="Revenue" insight="Conversions with recorded value">
        <Money minor={32000} currency="GHS" />
      </ChartCard>
      <div className="flex flex-wrap items-center gap-2">
        <Avatar name="Sample member" />
        <ConsentBadge status="granted" />
        <LifecycleBadge status="vip" />
        <TagChip label="Returning" />
        <ChannelIcon channel="sms" />
        <RelativeTime at={1700000000000} />
      </div>
      <UsageBanner used={90} max={100} label="Contacts" />
      <SystemBanner>Demo channel connected.</SystemBanner>
      <div id="table">
        <DataTable
          rows={options}
          columns={columns}
          getRowId={(row) => row.value}
          empty="No rows"
          bulkActions={() => <Button size="md" onClick={() => setConfirm(true)}>Review selection</Button>}
        />
      </div>
      <EmptyState
        title="No contacts yet"
        body="Import contacts to get started."
        actions={<Button size="md" onClick={() => setConfirm(true)}>Preview confirmation</Button>}
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove selected item?"
        consequence="This removes it from the preview selection."
        count={1}
        confirmLabel="Remove" pendingLabel="Removing…"
        destructive
        onConfirm={() => {
          setValue("")
          setResult("Selection removed")
        }}
      />
      <StepWizard
        steps={[
          {
            title: "Choose an item",
            content: <TagPicker options={options} value={value} onChange={setValue} />,
            validate: () => !!value,
          },
          { title: "Review", content: value },
        ]}
        onFinish={() => setResult("Wizard complete")}
      />
      <p role="status">{result}</p>
    </PageBody>
  )
}
