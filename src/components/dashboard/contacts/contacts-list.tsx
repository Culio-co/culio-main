"use client"

import { useDeferredValue, useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { IconDownload, IconPlus, IconSearch, IconTag, IconUpload, IconUsers } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import type { Filters } from "../../../../convex/contacts/lib"
import {
  Avatar,
  ConsentBadge,
  DataTable,
  EmptyState,
  LifecycleBadge,
  PageBody,
  PageHeader,
  RelativeTime,
  SearchField,
  TagChip,
  tabClassName,
  tabListClassName,
  useWorkspace,
  useWorkspacePaginatedQuery,
  useWorkspaceQuery,
} from "@/components/dashboard/kit"
import { Button, buttonVariants } from "@/components/ui/button"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { LoadSampleData } from "../home/sample-data"
import { AddContact } from "./add-contact"
import { ContactBulkActions } from "./bulk-actions"
import { ContactFilters } from "./filters"
import { ManageTags } from "./manage-tags"

const pageSize = 50
const contactViews: { label: string; lifecycleStage?: Filters["lifecycleStage"]; consent?: Filters["consent"] }[] = [
  { label: "All contacts" },
  { label: "New leads", lifecycleStage: "new_lead" },
  { label: "Customers", lifecycleStage: "customer" },
  { label: "VIP", lifecycleStage: "vip" },
  { label: "Opted out", consent: "do_not_message" },
]
const phoneStatus = { yes: "Available", no: "Unavailable", unknown: "Unknown" }

function nameOf(row: Doc<"contacts">) {
  return [row.firstName, row.lastName].filter(Boolean).join(" ") || row.phone
}

export function ContactsList() {
  const { businessId } = useWorkspace()
  return <WorkspaceContacts key={businessId} />
}

function WorkspaceContacts() {
  const { business, businessId, can, entitlements, usage, now } = useWorkspace()
  const path = usePathname()
  const params = useSearchParams()
  const canEdit = can("contacts.edit")
  const canExport = can("contacts.export")
  const canBulk = canEdit || canExport || can("contacts.delete") || can("campaigns.manage")
  const options = useWorkspaceQuery(api.contacts.queries.filterOptions, {})
  const [search, setSearch] = useState("")
  const [applied, setApplied] = useState<Filters>({})
  const [formVersion, setFormVersion] = useState(0)
  const [tableVersion, setTableVersion] = useState(0)
  const [manageTags, setManageTags] = useState(false)
  const deferredSearch = useDeferredValue(search.trim())
  const tags = applied.tagIds?.filter((id) => !options || options.tags.some((tag) => tag._id === id))
  const segmentId =
    options && !options.segments.some((segment) => segment.id === applied.segmentId)
      ? undefined
      : applied.segmentId
  const filters: Filters = {
    ...applied,
    tagIds: tags?.length ? tags : undefined,
    segmentId,
    customFields: entitlements.features.custom_fields ? applied.customFields : undefined,
    search: deferredSearch || undefined,
  }
  const hasFilters = Object.values(filters).some((value) => value !== undefined)
  const appliedCount = Object.entries(filters).filter(
    ([key, value]) => key !== "search" && value !== undefined,
  ).length
  const { results, status, loadMore } = useWorkspacePaginatedQuery(
    api.contacts.queries.list,
    { filters },
    pageSize,
  )
  const more = status === "CanLoadMore" || status === "LoadingMore"
  const jobId = canExport ? params.get("export") : null
  const download = useWorkspaceQuery(api.contacts.exportData.download, jobId ? { jobId } : "skip")
  const members = new Map(options?.members.map((member) => [member.userId, member.name]))
  const tagNames = new Map(options?.tags.map((tag) => [tag._id, tag.name]))
  const addOpen = canEdit && params.get("new") === "1"

  function setParam(name: string, value?: string) {
    const next = new URLSearchParams(window.location.search)
    if (value) next.set(name, value)
    else next.delete(name)
    window.history.replaceState(null, "", next.size ? `${path}?${next}` : path)
  }
  const showAdd = () => setParam("new", "1")
  const resetSelection = () => setTableVersion((current) => current + 1)
  function clearFilters() {
    setSearch("")
    setApplied({})
    setFormVersion(current => current + 1)
    resetSelection()
  }
  const exportReady = download?.status === "ready" && download.url && (download.expiresAt ?? 0) > now
  const empty = hasFilters ? (
    <EmptyState
      icon={<IconSearch aria-hidden />}
      title={more ? "No matches on this page" : "No matching contacts"}
      body={more ? "Load the next page to keep looking." : "Try another search or clear your filters."}
      actions={<Button variant="outline" onClick={clearFilters}>Clear search and filters</Button>}
    />
  ) : (
    <EmptyState
      title="A little context. Better conversations."
      body="Add customers to send campaigns and personalize follow-ups. Bring your existing list, or start with your first contact."
      icon={<IconUsers aria-hidden />}
      actions={
        canEdit && (
          <>
            <Button onClick={showAdd}>
              <IconPlus aria-hidden /> Add contact
            </Button>
            <Link className={buttonVariants({ variant: "outline" })} href={deepLinks.importContacts}>
              Import contacts
            </Link>
            <LoadSampleData label="Start with sample contacts" />
          </>
        )
      }
    />
  )

  return (
    <PageBody>
      <PageHeader
        title="Contacts"
        description={`Know your customers. ${usage.contactCount.toLocaleString()} ${usage.contactCount === 1 ? "contact" : "contacts"} in ${business.name}.`}
        actions={
          canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setManageTags(true)}>
                <IconTag aria-hidden /> Manage tags
              </Button>
              <Link className={buttonVariants({ variant: "outline" })} href={deepLinks.importContacts}>
                <IconUpload aria-hidden className="size-4" /> Import
              </Link>
              <Button onClick={showAdd}>
                <IconPlus aria-hidden /> Add contact
              </Button>
            </div>
          )
        }
      />

      {jobId && (
        <section
          role="status"
          aria-label="Contact export"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm"
        >
          {exportReady ? (
            <>
              <p>
                {download.count.toLocaleString()} {download.count === 1 ? "contact" : "contacts"} exported.
                The download expires in five minutes.
              </p>
              <a
                href={download.url ?? undefined}
                download
                className={buttonVariants({ variant: "outline" })}
              >
                <IconDownload aria-hidden className="size-4" /> Download CSV
              </a>
            </>
          ) : (
            <p>
              {download === undefined || download?.status === "pending"
                ? "Preparing your CSV…"
                : download?.status === "failed"
                  ? "Export failed. Select contacts and try again."
                  : "This export is no longer available."}
            </p>
          )}
          <Button size="sm" variant="ghost" onClick={() => setParam("export")}>
            Dismiss
          </Button>
        </section>
      )}

      <div role="tablist" aria-label="Contact views" className={tabListClassName}>
        {contactViews.map((view) => {
          const selected = view.lifecycleStage === applied.lifecycleStage && view.consent === applied.consent
          return (
            <button key={view.label} type="button" role="tab" aria-selected={selected} className={tabClassName}
              onClick={() => {
                setApplied((current) => ({ ...current, lifecycleStage: view.lifecycleStage, consent: view.consent }))
                resetSelection()
              }}>
              {view.label}
            </button>
          )
        })}
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            label="Search contacts"
            placeholder="Search name, phone, or email"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {appliedCount > 0 && (
            <span className="inline-flex h-8 items-center gap-2 rounded-lg bg-primary/8 px-2.5 text-sm text-primary" role="status">
              {appliedCount} active {appliedCount === 1 ? "filter" : "filters"}
              <button type="button" className="font-medium underline-offset-4 hover:underline" onClick={clearFilters}>Clear</button>
            </span>
          )}
        </div>
        <ContactFilters
          key={formVersion}
          options={options}
          timezone={business.timezone}
          customFieldsEnabled={!!entitlements.features.custom_fields}
          onApply={(next) => {
            setApplied(next)
            resetSelection()
          }}
          onClear={() => {
            setApplied({})
            resetSelection()
          }}
        />
      </div>

      <DataTable<Doc<"contacts">>
        key={`${tableVersion}:${JSON.stringify(filters)}`}
        label="Contacts"
        mobileCards
        columnStorageKey={`culio.contacts.columns.${businessId}`}
        rows={results}
        getRowId={(row) => row._id}
        selectLabel={nameOf}
        loading={status === "LoadingFirstPage"}
        empty={empty}
        loadMore={more ? () => loadMore(pageSize) : undefined}
        loadingMore={status === "LoadingMore"}
        bulkActions={
          canBulk
            ? (rows) => (
                <ContactBulkActions
                  key={rows
                    .map((row) => row._id)
                    .sort()
                    .join(",")}
                  ids={rows.map((row) => row._id)}
                  filters={filters}
                  options={options}
                  canSelectMore={more || rows.length < results.length}
                  onDone={resetSelection}
                  onExport={(id: Id<"contactExports">) => setParam("export", id)}
                />
              )
            : undefined
        }
        columns={[
          {
            id: "name",
            header: "Name",
            accessorFn: nameOf,
            enableHiding: false,
            cell: ({ row }) => (
              <Link
                href={deepLinks.contact(row.original._id)}
                className="group/name flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="hidden shrink-0 md:inline-flex"><Avatar name={nameOf(row.original)} /></span>
                <span className="grid min-w-0">
                  <span className="truncate font-medium group-hover/name:underline">
                    {nameOf(row.original)}
                    {row.original.isSample && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(Sample)</span>}
                  </span>
                  {nameOf(row.original) !== row.original.phone && (
                    <span className="hidden text-xs text-muted-foreground tabular-nums md:block">{row.original.phone}</span>
                  )}
                </span>
              </Link>
            ),
          },
          {
            id: "phone",
            header: "Phone",
            accessorKey: "phone",
            cell: ({ row }) => (
              <span className="whitespace-nowrap tabular-nums">{row.original.phone}</span>
            ),
          },
          {
            id: "whatsapp",
            header: "WhatsApp",
            accessorKey: "whatsapp",
            cell: ({ row }) => (
              <span className={row.original.whatsapp === "yes" ? "" : "text-muted-foreground"}>{phoneStatus[row.original.whatsapp]}</span>
            ),
          },
          {
            id: "tags",
            header: "Tags",
            enableSorting: false,
            cell: ({ row }) => (
              <div className="flex min-w-16 flex-wrap gap-1">
                {row.original.tagIds.length ? (
                  row.original.tagIds.map(
                    (id) => tagNames.has(id) && <TagChip key={id} label={tagNames.get(id)!} />,
                  )
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </div>
            ),
          },
          {
            id: "lastInteraction",
            header: "Last interaction",
            accessorKey: "lastInteractionAt",
            cell: ({ row }) =>
              row.original.lastInteractionAt ? (
                <RelativeTime at={row.original.lastInteractionAt} />
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
          {
            id: "lastCampaign",
            header: "Last campaign",
            accessorKey: "lastCampaignAt",
            cell: ({ row }) =>
              row.original.lastCampaignAt ? (
                <RelativeTime at={row.original.lastCampaignAt} />
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
          {
            id: "consent",
            header: "Consent",
            accessorFn: (row) => row.consent.status,
            cell: ({ row }) => <ConsentBadge status={row.original.consent.status} />,
          },
          {
            id: "lifecycle",
            header: "Lifecycle stage",
            accessorKey: "lifecycleStage",
            cell: ({ row }) => <LifecycleBadge status={row.original.lifecycleStage} />,
          },
          {
            id: "owner",
            header: "Owner",
            accessorFn: (row) => members.get(row.ownerUserId ?? "") ?? "",
            cell: ({ row }) =>
              members.get(row.original.ownerUserId ?? "") ?? (
                <span className="text-muted-foreground">Unassigned</span>
              ),
          },
        ]}
      />
      {addOpen && <AddContact onClose={() => setParam("new")} />}
      {manageTags && canEdit && (
        <ManageTags tags={options?.tags ?? []} onClose={() => setManageTags(false)} />
      )}
    </PageBody>
  )
}
