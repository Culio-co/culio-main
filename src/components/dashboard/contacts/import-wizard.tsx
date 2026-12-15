"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { LineSkeleton } from "@/components/dashboard/kit/states"
import { Skeleton } from "@/components/ui/skeleton"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useAction, useMutation } from "convex/react"
import { ConvexError } from "convex/values"
import { IconDownload, IconFileTypeCsv, IconJson, IconUpload } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { MAX_FILE_BYTES, MAX_ROWS, type DateFormat } from "../../../../convex/imports/fields"
import { BackLink,
  EmptyState,
  PageBody,
  PageHeader,
  RelativeTime,
  StatusBadge,
  StepWizard,
  useRunAction,
  useUpgradeGate,
  upgradeReason,
  useWorkspace,
  useWorkspaceQuery,
} from "@/components/dashboard/kit"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { jsonToCsv } from "@/lib/dashboard/json-to-csv"
import { Mapping, ReviewCounts, TagChoices, selectClass, type ImportJob } from "./import-review"

const sample =
  "Name,Phone,Email,WhatsApp available,Last visit,Tags,Preferred service,Birthday,Consent source\r\nAma Mensah,0241234567,ama@example.com,Yes,2026-01-15,Returning,Delivery,03-15,In person\r\n"
const sampleUrl = "data:text/csv;charset=utf-8," + encodeURIComponent(sample)
const sampleJson = JSON.stringify([
  {
    name: "Ama Mensah",
    phone: "0241234567",
    email: "ama@example.com",
    whatsappAvailable: "Yes",
    lastVisit: "2026-01-15",
    tags: ["Returning"],
    preferredService: "Delivery",
    birthday: "03-15",
    consentSource: "In person",
  },
], null, 2)
const sampleJsonUrl = "data:application/json;charset=utf-8," + encodeURIComponent(sampleJson)
const isJson = (file: File) => /\.json$/i.test(file.name)
const busyStatus: Partial<Record<ImportJob["status"], string>> = {
  uploaded: "Waiting to process the upload",
  parsing: "Reading CSV",
  analyzing: "Checking rows",
  importing: "Importing contacts",
}
const consentOptions = {
  granted: "Customer gave permission",
  service_only: "Customer transacted with us and can receive service messages",
  unknown: "Unknown consent",
  do_not_message: "Do not message",
} satisfies Record<NonNullable<Doc<"imports">["consentChoice"]>, string>
const duplicateOptions = {
  skip: "Skip",
  update: "Update empty fields only",
  overwrite: "Overwrite with values from the CSV",
} satisfies Record<Doc<"imports">["duplicateStrategy"], string>

type Consent = keyof typeof consentOptions
type Duplicate = keyof typeof duplicateOptions

export function ContactImport() {
  const { businessId, can } = useWorkspace()
  if (!can("contacts.edit"))
    return (
      <PageBody>
        <EmptyState
          title="Import unavailable"
          body="Ask a workspace admin for permission to import contacts."
        />
      </PageBody>
    )
  return <ImportRoute key={businessId} />
}

function ImportRoute() {
  const params = useSearchParams()
  const router = useRouter()
  const importId = params.get("import")
  const modal = params.get("dialog") === "1"
  const job = useWorkspaceQuery(api.imports.queries.get, importId ? { importId } : "skip")
  const recent = useWorkspaceQuery(api.imports.queries.recent, importId ? "skip" : {})
  function href(id?: string) {
    const search = new URLSearchParams()
    if (modal) search.set("dialog", "1")
    if (id) search.set("import", id)
    return deepLinks.importContacts + (search.size ? "?" + search : "")
  }
  let content: ReactNode
  if (!importId)
    content = (
      <>
        <Upload onCreate={(id) => router.replace(href(id))} />
        {!!recent?.length && (
          <section className="grid gap-2 border-t pt-4">
            <h2 className="font-semibold">Recent imports</h2>
            <ul className="divide-y">
              {recent.map((item) => (
                <li className="flex flex-wrap items-center gap-3 py-2 text-sm" key={item.id}>
                  <Link
                    href={href(item.id)}
                    className="min-w-0 grow break-all font-medium underline-offset-2 hover:underline"
                  >
                    {item.fileName}
                  </Link>
                  <StatusBadge status={item.status} />
                  <RelativeTime at={item.createdAt} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    )
  else if (job === undefined)
    content = (
      <div role="status" className="grid gap-4">
        <span className="sr-only">Loading import…</span>
        <div aria-hidden className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <LineSkeleton className="font-medium" bar="w-48" />
          <Skeleton className="h-5.5 w-20 rounded-md" />
        </div>
        <div aria-hidden className="grid gap-3 text-sm sm:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="rounded-xl border border-edge bg-card p-3">
              <LineSkeleton bar="w-16" />
              <LineSkeleton className="text-xl" bar="w-10" />
            </div>
          ))}
        </div>
      </div>
    )
  else if (!job)
    content = (
      <EmptyState
        title="Import unavailable"
        body="This import is not available in your workspace."
        actions={
          <Link href={href()} className={buttonVariants({ size: "md" })}>
            Start an import
          </Link>
        }
      />
    )
  else content = <ImportJobView key={job.id} job={job} startHref={href()} />
  if (modal)
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) router.push("/dashboard/contacts")
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogTitle>Import contacts</DialogTitle>
          <DialogDescription>Upload a CSV or JSON file and review the rows before importing.</DialogDescription>
          <div className="grid gap-5">{content}</div>
        </DialogContent>
      </Dialog>
    )
  return (
    <PageBody>
      <PageHeader
        title="Import contacts"
        breadcrumb={
          <BackLink href="/dashboard/contacts">Contacts</BackLink>
        }
      />
      <div className="grid gap-5">{content}</div>
    </PageBody>
  )
}

function useImportCall() {
  const upgrade = useUpgradeGate()
  return async function checked<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation()
    } catch (cause) {
      const data = cause instanceof ConvexError && typeof cause.data === "object" ? cause.data : null
      const message =
        typeof data?.message === "string"
          ? data.message
          : "The operation couldn’t finish. Please try again."
      if (data?.code === "PLAN_LIMIT")
        upgrade(upgradeReason(message, data))
      throw new Error(message)
    }
  }
}

function Upload({ onCreate }: { onCreate: (id: Id<"imports">) => void }) {
  const { businessId, can } = useWorkspace()
  const params = useSearchParams()
  const format = params.get("format") === "json" ? "JSON" : "CSV"
  const [file, setFile] = useState<File>()
  const [campaignList, setCampaignList] = useState(
    () => params.get("mode") === "campaign" && can("campaigns.manage"),
  )
  const [hover, setHover] = useState(false)
  const generate = useMutation(api.imports.mutations.generateUploadUrl)
  const create = useMutation(api.imports.mutations.create)
  const run = useImportCall()

  async function upload() {
    if (!file || !/\.(csv|json)$/i.test(file.name) || !file.size || file.size > MAX_FILE_BYTES)
      throw new Error("Choose a non-empty CSV or JSON file up to 10 MB.")
    // Imports run on CSV, so a JSON list is converted here and named to match.
    const csv = isJson(file)
      ? new File([jsonToCsv(await file.text(), MAX_ROWS)], file.name.replace(/\.json$/i, ".csv"), { type: "text/csv" })
      : file
    if (csv.size > MAX_FILE_BYTES) throw new Error("Choose a file up to 10 MB.")
    await send(csv)
  }

  async function send(file: File) {
    const bytes = await file.arrayBuffer()
    const sha256 = btoa(
      String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))),
    )
    const { grantId, url } = await run(() => generate({ businessId, size: file.size, sha256 }))
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/csv" },
      body: file,
    })
    if (!response.ok) throw new Error("The file couldn’t upload. Please try again.")
    const { storageId } = (await response.json()) as { storageId: Id<"_storage"> }
    const id = await run(() =>
      create({ businessId, grantId, fileStorageId: storageId, fileName: file.name, campaignList }),
    )
    onCreate(id)
  }

  return (
    <StepWizard
      finishLabel={`Upload ${file && isJson(file) ? "JSON" : file ? "CSV" : format}`}
      finishPendingLabel="Uploading…"
      stepOffset={0}
      totalSteps={6}
      onFinish={upload}
      steps={[
        {
          title: `Upload a ${format} file`,
          content: (
            <div className="grid gap-4">
              <label
                className={`grid cursor-pointer justify-items-center gap-2 rounded-lg border border-dashed p-6 text-center ${hover ? "border-primary bg-primary/5" : "bg-card"}`}
                onDragOver={(event) => {
                  event.preventDefault()
                  setHover(true)
                }}
                onDragLeave={() => setHover(false)}
                onDrop={(event) => {
                  event.preventDefault()
                  setHover(false)
                  setFile(event.dataTransfer.files[0])
                }}
              >
                <IconUpload className="size-6" aria-hidden />
                <span className="font-medium">{file?.name ?? `Drop a ${format} file here or choose one`}</span>
                <span className="text-sm text-muted-foreground">Up to 10 MB and 50,000 rows</span>
                <input
                  className="sr-only"
                  type="file"
                  accept=".csv,text/csv,.json,application/json"
                  aria-label={`Choose ${format} file`}
                  onChange={(event) => setFile(event.target.files?.[0])}
                />
              </label>
              {format === "JSON" ? (
                <a
                  className="inline-flex w-fit items-center gap-2 text-sm underline"
                  href={sampleJsonUrl}
                  download="contacts-sample.json"
                >
                  <IconJson className="size-4" aria-hidden /> Download sample JSON
                </a>
              ) : (
                <a
                  className="inline-flex w-fit items-center gap-2 text-sm underline"
                  href={sampleUrl}
                  download="contacts-sample.csv"
                >
                  <IconFileTypeCsv className="size-4" aria-hidden /> Download sample CSV
                </a>
              )}
              {can("campaigns.manage") && (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={campaignList}
                    onCheckedChange={setCampaignList}
                  />{" "}
                  Create a static segment for a campaign
                </label>
              )}
            </div>
          ),
        },
      ]}
    />
  )
}

function ImportJobView({ job, startHref }: { job: ImportJob; startHref: string }) {
  const { businessId, can } = useWorkspace()
  const download = useAction(api.imports.actions.errors)
  const run = useRunAction()
  const [report, setReport] = useState<string>()
  const [fetching, setFetching] = useState(false)
  const editing = job.status === "mapping" || job.status === "analyzing" || job.status === "ready"
  const running = busyStatus[job.status]
  const processed = job.counts.total
    ? Math.min(100, Math.round((job.processed * 100) / job.counts.total))
    : 0
  const finished = job.status === "completed" || job.status === "failed" || job.status === "cancelled"

  async function errorReport() {
    setFetching(true)
    try {
      const result = await run(() => download({ businessId, importId: job.id }))
      if (result) setReport(result.url)
    } finally {
      setFetching(false)
    }
  }

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <h2 className="break-all font-medium">{job.fileName}</h2>
        <StatusBadge status={job.status} />
      </header>
      {running && (
        <div className="grid gap-2" role="status">
          <p className="text-sm">
            {running}
            {job.status === "importing" || job.status === "analyzing"
              ? ` · ${job.processed.toLocaleString()} of ${job.counts.total.toLocaleString()} rows`
              : job.counts.total
                ? ` · ${job.counts.total.toLocaleString()} rows read`
                : "…"}
          </p>
          {(job.status === "importing" || job.status === "analyzing") && (
            <progress
              aria-label={running}
              className="h-2 w-full accent-primary"
              value={processed}
              max={100}
            />
          )}
          {job.status === "importing" && (
            <p className="text-sm text-muted-foreground">
              You can leave this page. The import will continue in the background.
            </p>
          )}
        </div>
      )}
      {editing &&
        (job.canContinue ? (
          <ConfigureImport job={job} />
        ) : (
          <p className="text-sm text-muted-foreground">
            The person who uploaded this file can continue the import.
          </p>
        ))}
      {finished && (
        <>
          {job.error && (
            <p className="text-sm text-destructive" role="alert">
              {job.error}
            </p>
          )}
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            {(
              [
                ["Imported", job.counts.imported],
                ["Updated", job.counts.updated],
                ["Skipped", job.counts.skipped],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-xl border border-edge bg-card p-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums">{value.toLocaleString()}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            {job.canDownload &&
              (job.counts.skipped > 0 || job.counts.invalid > 0) &&
              (report ? (
                <a
                  href={report}
                  className={buttonVariants({ size: "md", variant: "outline" })}
                  download="contact-import-errors.csv"
                >
                  <IconDownload className="size-4" aria-hidden /> Download error CSV
                </a>
              ) : (
                <Button size="md" variant="outline" loading={fetching} loadingText="Preparing…" onClick={errorReport}>
                  Download rows with errors
                </Button>
              ))}
            {job.status === "completed" && job.segmentId && can("campaigns.manage") && (
              <Link href={deepLinks.campaign({ segmentId: job.segmentId })} className={buttonVariants({ size: "md" })}>
                Use in new campaign
              </Link>
            )}
            <Link href="/dashboard/contacts" className={buttonVariants({ size: "md", variant: "outline" })}>
              View contacts
            </Link>
            <Link href={startHref} className={buttonVariants({ size: "md", variant: "ghost" })}>
              Import another file
            </Link>
          </div>
        </>
      )}
    </div>
  )
}

function ConfigureImport({ job }: { job: ImportJob }) {
  const { businessId } = useWorkspace()
  const configuration = useWorkspaceQuery(api.imports.queries.configuration, {})
  const analyze = useMutation(api.imports.mutations.analyze)
  const start = useMutation(api.imports.mutations.start)
  const run = useImportCall()
  const [mapping, setMapping] = useState(job.mapping)
  const [dateFormat, setDateFormat] = useState<DateFormat>(job.dateFormat)
  const [strategy, setStrategy] = useState<Duplicate>("skip")
  const [consent, setConsent] = useState<Consent>()
  const [tagIds, setTagIds] = useState<Id<"tags">[]>([])
  const [tagNames, setTagNames] = useState("")
  const [useDefaultTag, setDefaultTag] = useState(true)
  const count = job.newContacts
  const fit = Math.min(count, job.remaining ?? count)
  const noConsent = consent && consent !== "unknown" ? 0 : job.counts.noConsent

  async function submitMapping() {
    await run(() => analyze({ businessId, importId: job.id, mapping, dateFormat }))
    return true
  }

  async function submitImport() {
    if (!consent || job.status !== "ready")
      throw new Error("Wait for the review and choose a consent option.")
    await run(() =>
      start({
        businessId,
        importId: job.id,
        duplicateStrategy: strategy,
        consentChoice: consent,
        tagIds,
        newTagNames: tagNames.split(","),
        useDefaultTag,
      }),
    )
  }

  return (
    <StepWizard
      stepOffset={1}
      startIndex={job.status === "ready" || job.status === "analyzing" ? 1 : 0}
      finishLabel="Start import"
      finishPendingLabel="Starting import…"
      onFinish={submitImport}
      steps={[
        {
          title: "Map columns",
          validate: submitMapping,
          content: (
            <Mapping
              job={job}
              mapping={mapping}
              format={dateFormat}
              configuration={configuration}
              onMapping={setMapping}
              onFormat={setDateFormat}
            />
          ),
        },
        {
          title: "Review duplicates",
          validate: () => {
            if (job.status !== "ready") throw new Error("Wait for the row checks to finish.")
            return true
          },
          content: (
            <>
              {job.status === "ready" && <ReviewCounts job={job} noConsent={noConsent} />}
              <label className="grid w-fit gap-1 text-sm">
                Contacts already in the workspace
                <select
                  className={selectClass}
                  value={strategy}
                  onChange={(event) => setStrategy(event.target.value as Duplicate)}
                >
                  {Object.entries(duplicateOptions).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ),
        },
        {
          title: "Confirm consent",
          validate: () => {
            if (!consent || (configuration?.requireConsent && consent === "unknown"))
              throw new Error("Choose how these contacts gave consent.")
            return true
          },
          content: (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm text-muted-foreground">
                Choose the consent that applies to this file.
              </legend>
              {Object.entries(consentOptions).map(([value, label]) => (
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-edge bg-card p-3 text-sm has-checked:border-primary/40 has-checked:bg-primary/5" key={value}>
                  <input
                    className="mt-0.5"
                    type="radio"
                    name="import-consent"
                    value={value}
                    checked={consent === value}
                    disabled={value === "unknown" && configuration?.requireConsent !== false}
                    onChange={() => setConsent(value as Consent)}
                  />
                  {label}
                </label>
              ))}
              {configuration?.requireConsent && (
                <p className="text-sm text-muted-foreground">
                  Your workspace requires a consent choice for imports.
                </p>
              )}
            </fieldset>
          ),
        },
        {
          title: "Tag imported contacts",
          content: (
            <TagChoices
              configuration={configuration}
              ids={tagIds}
              onIds={setTagIds}
              names={tagNames}
              onNames={setTagNames}
              useDefault={useDefaultTag}
              onDefault={setDefaultTag}
              defaultTag={job.defaultTag}
            />
          ),
        },
        {
          title: "Start import",
          content: (
            <>
              <ReviewCounts job={job} noConsent={noConsent} />
              <p className={fit < count ? "text-sm text-destructive" : "text-sm"}>
                {fit.toLocaleString()} of {count.toLocaleString()} new contacts fit your plan limit.
              </p>
              {fit < count && (
                <p className="text-sm text-muted-foreground">
                  Upgrade your plan or upload a smaller file to continue.
                </p>
              )}
              <p className="text-sm">
                Existing contacts: {duplicateOptions[strategy]}. Consent:{" "}
                {consent ? consentOptions[consent] : "Choose a consent option"}.
              </p>
            </>
          ),
        },
      ]}
    />
  )
}
