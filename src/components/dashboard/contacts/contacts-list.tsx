"use client"

import { SearchIcon } from "@/components/ui/search-icon"
import { useDeferredValue, useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { useMutation } from "convex/react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { IconFileExport, IconFilter2, IconPlus, IconTag, IconUsers } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import type { Filters } from "../../../../convex/contacts/lib"
import { dayKey } from "../../../../convex/lib/time"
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
  TabIndicator,
  tabListClassName,
  useRunAction,
  useWorkspace,
  useWorkspacePaginatedQuery,
  useWorkspaceQuery,
} from "@/components/dashboard/kit"
import { cn } from "@/lib/utils"
import { Button, buttonVariants } from "@/components/ui/button"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { LoadSampleData } from "../home/sample-data"
import { AddContact } from "./add-contact"
import { ContactBulkActions } from "./bulk-actions"
import { AddContactMenu } from "./add-contact-menu"
import { ContactFilters } from "./filters"
import { dateFilterBounds, DateRangeFilter, TagsFilter, toolbarButtonClassName, type DateFilter } from "./toolbar"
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

/** The contact's name, or empty when we don't know it. */
function fullName(row: Doc<"contacts">) {
  return [row.firstName, row.lastName].filter(Boolean).join(" ")
}

/** A label for the contact in controls and screen-reader text: their name, else their phone. */
function nameOf(row: Doc<"contacts">) {
  return fullName(row) || row.phone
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
  const [tagIds, setTagIds] = useState<NonNullable<Filters["tagIds"]>>([])
  const [dates, setDates] = useState<DateFilter>({ preset: "all" })
  const [moreOpen, setMoreOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const moreId = useId()
  const startExport = useMutation(api.contacts.mutations.bulk)
  const run = useRunAction()
  const today = dayKey(now, business.timezone)
  const [formVersion, setFormVersion] = useState(0)
  const [tableVersion, setTableVersion] = useState(0)
  const [manageTags, setManageTags] = useState(false)
  const deferredSearch = useDeferredValue(search.trim())
  const tags = tagIds.filter((id) => !options || options.tags.some((tag) => tag._id === id))
  const segmentId =
    options && !options.segments.some((segment) => segment.id === applied.segmentId)
      ? undefined
      : applied.segmentId
  const filters: Filters = {
    ...applied,
    ...dateFilterBounds(dates, today, business.timezone),
    tagIds: tags.length ? tags : undefined,
    segmentId,
    customFields: entitlements.features.custom_fields ? applied.customFields : undefined,
    search: deferredSearch || undefined,
  }
  const hasFilters = Object.values(filters).some((value) => value !== undefined)
  // The More filters badge counts the panel's own filters, not the ones the tabs set.
  const activeView = contactViews.find((view) => view.lifecycleStage === applied.lifecycleStage && view.consent === applied.consent)
  const moreCount = Object.entries(applied).filter(
    ([key, value]) => value !== undefined && !(activeView && (key === "lifecycleStage" || key === "consent")),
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
    setTagIds([])
    setDates({ preset: "all" })
    setFormVersion(current => current + 1)
    resetSelection()
  }
  async function exportContacts() {
    setExporting(true)
    try {
      const result = await run(() => startExport({ businessId, selection: { filters }, action: { type: "export" } }))
      if (result?.exportId) setParam("export", result.exportId)
    } finally {
      setExporting(false)
    }
  }
  // A finished export downloads on its own and reports through a toast; the URL param only tracks the running job.
  const handledExport = useRef<string>(null)
  useEffect(() => {
    if (!jobId || handledExport.current === jobId) return
    if (download === undefined || download?.status === "pending") {
      toast.loading("Preparing your CSV…", { id: jobId })
      return
    }
    handledExport.current = jobId
    const next = new URLSearchParams(window.location.search)
    next.delete("export")
    window.history.replaceState(null, "", next.size ? `${path}?${next}` : path)
    const { url, count } = download ?? {}
    if (download?.status !== "ready" || !url || (download.expiresAt ?? 0) <= Date.now()) {
      toast.error(download?.status === "failed" ? "Export failed. Try again." : "This export is no longer available.", { id: jobId })
      return
    }
    const title = `${count?.toLocaleString()} ${count === 1 ? "contact" : "contacts"} exported`
    saveCsv(url).then(
      () => toast.success(title, { id: jobId, description: "Your CSV download has started." }),
      () => toast.success(title, {
        id: jobId,
        description: "The download expires in five minutes.",
        action: { label: "Download", onClick: () => window.open(url, "_blank", "noopener") },
      }),
    )
  }, [jobId, download, path])
  const empty = hasFilters ? (
    <EmptyState
      icon={<SearchIcon aria-hidden />}
      title={more ? "No matches on this page" : "No matching contacts"}
      body={more ? "Load the next page to keep looking." : "Try another search or clear your filters."}
      actions={<Button size="md" variant="outline" onClick={clearFilters}>Clear search and filters</Button>}
    />
  ) : (
    <EmptyState
      title="A little context. Better conversations."
      body="Add customers to send campaigns and personalize follow-ups. Bring your existing list, or start with your first contact."
      icon={<IconUsers aria-hidden />}
      actions={
        canEdit && (
          <>
            <Button size="md" onClick={showAdd}>
              <IconPlus aria-hidden /> Add contact
            </Button>
            <Link className={buttonVariants({ size: "md", variant: "outline" })} href={deepLinks.importContacts}>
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
              <Button size="md" variant="outline" onClick={() => setManageTags(true)}>
                <IconTag aria-hidden /> Manage tags
              </Button>
              <AddContactMenu onManual={showAdd} />
            </div>
          )
        }
      />

      <div className="-mt-5 grid gap-3">
        <div className="-mx-4 grid gap-3 border-b border-sidebar-border px-4 py-3 md:-mx-6 md:px-6">
          <div role="group" aria-label="Contact filters" className="flex flex-wrap items-center gap-2">
            <SearchField
              label="Search contacts"
              placeholder="Search contacts…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="sm:max-w-sm"
              inputClassName="h-9 rounded-xl"
            />
            <DateRangeFilter value={dates} today={today} onChange={(next) => {
              setDates(next)
              resetSelection()
            }} />
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <TagsFilter options={options} value={tags} onChange={(next) => {
                setTagIds(next)
                resetSelection()
              }} />
              <Button size="md"
                variant="outline"
                aria-expanded={moreOpen}
                aria-controls={moreId}
                className={cn(toolbarButtonClassName, moreCount > 0 && "border-primary/30 text-primary")}
                onClick={() => setMoreOpen((current) => !current)}
              >
                <IconFilter2 aria-hidden /> More Filters
                {moreCount > 0 && <span className="rounded-full bg-primary/10 px-1.5 text-xs tabular-nums">{moreCount}</span>}
              </Button>
              {canExport && (
                <>
                  <span aria-hidden className="mx-1 hidden h-6 w-px bg-sidebar-border sm:block" />
                  <Button size="md" variant="outline" className={toolbarButtonClassName} loading={exporting} loadingText="Exporting…" onClick={() => void exportContacts()}>
                    <IconFileExport aria-hidden /> Export
                  </Button>
                </>
              )}
            </div>
          </div>
          <ContactFilters
            key={formVersion}
            id={moreId}
            open={moreOpen}
            options={options}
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

        <div role="tablist" aria-label="Contact views" className={tabListClassName}>
          <TabIndicator />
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
      </div>

      <DataTable<Doc<"contacts">>
        key={`${tableVersion}:${JSON.stringify(filters)}`}
        label="Contacts"
        mobileCards
        columnStorageKey={`culio.contacts.columns.${businessId}`}
        rows={results}
        getRowId={(row) => row._id}
        selectLabel={nameOf}
        rowHref={(row) => deepLinks.contact(row._id)}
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
            accessorFn: fullName,
            enableHiding: false,
            meta: { skeleton: "avatar" },
            cell: ({ row }) => (
              <Link
                href={deepLinks.contact(row.original._id)}
                className="flex min-w-0 items-center gap-2.5 rounded-md"
              >
                <span className="hidden shrink-0 md:inline-flex"><Avatar name={nameOf(row.original)} className="size-8" /></span>
                <span className="grid min-w-0">
                  <span className="truncate font-medium">
                    {fullName(row.original) || (
                      <span className="font-normal text-muted-foreground">
                        N/A<span className="sr-only">, {row.original.phone}</span>
                      </span>
                    )}
                    {row.original.isSample && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(Sample)</span>}
                  </span>
                  {fullName(row.original) && (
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
            meta: { skeleton: "pill" },
            cell: ({ row }) => <ConsentBadge status={row.original.consent.status} />,
          },
          {
            id: "lifecycle",
            header: "Lifecycle stage",
            accessorKey: "lifecycleStage",
            meta: { skeleton: "pill" },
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

/** Storage URLs live on another origin, where `<a download>` is ignored, so fetch the file and save it locally. */
async function saveCsv(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Download failed with ${response.status}`)
  const href = URL.createObjectURL(await response.blob())
  const link = document.createElement("a")
  link.href = href
  link.download = `contacts-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
