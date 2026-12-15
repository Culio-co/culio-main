"use client"

import { useAction, useMutation } from "convex/react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { loadingFormClassName, PageBody, PageHeader, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { field, FormSection, panel, PanelHeading, SaveForm, TextField } from "./forms"

export function ProfileSettings() {
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.workspace.settings.get, {})
  const save = useMutation(api.workspace.settings.updateBusiness)
  // Until the values arrive, the same cards show with bars in place of the logo and controls.
  const business = data?.business
  const socialKeys = Object.keys(business?.socials ?? {})
  for (const key of ["Instagram", "Facebook", "LinkedIn", "TikTok", "X"]) {
    if (socialKeys.length < 12 && !socialKeys.some(existing => existing.toLowerCase() === key.toLowerCase())) socialKeys.push(key)
  }
  return <PageBody>
    <PageHeader title="Business profile" description="How your business appears to customers and your team." />
    <LogoEditor key={`logo-${businessId}`} logo={data?.logo ?? null} loading={!data} />
    <SaveForm key={`details-${businessId}:${!data}`} title="Business details" loading={!data} save={form => save({
      businessId, name: field(form, "name"), industry: field(form, "industry"), country: field(form, "country"),
      city: field(form, "city"), timezone: field(form, "timezone"), currency: field(form, "currency"),
      website: field(form, "website"), brandColor: field(form, "brandColor"),
      socials: Object.fromEntries(socialKeys.map(key => [key, field(form, "social_" + key)])),
    })}>
      <FormSection title="Basics" description="Your business name and what you do.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Business name" name="name" required maxLength={120} defaultValue={business?.name} />
          <TextField label="Industry" name="industry" maxLength={120} defaultValue={business?.industry} />
          <TextField label="Website" name="website" type="url" defaultValue={business?.website} />
          <TextField label="Brand color" name="brandColor" maxLength={7} placeholder="#FF742E" defaultValue={business?.brandColor} />
        </div>
      </FormSection>
      <FormSection title="Location and currency" description="Used for send windows, dates, and prices.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Country code" name="country" required maxLength={2} placeholder="GH" defaultValue={business?.country} />
          <TextField label="City" name="city" required defaultValue={business?.city} />
          <TextField label="Time zone" name="timezone" required placeholder="Africa/Accra" defaultValue={business?.timezone} />
          <TextField label="Currency code" name="currency" required maxLength={3} placeholder="GHS" defaultValue={business?.currency} />
        </div>
      </FormSection>
      <FormSection title="Social links" description="Where customers can find you online.">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="sr-only">Social links</legend>
          {socialKeys.map(key => <TextField key={key} label={key[0].toUpperCase() + key.slice(1)} name={"social_" + key}
            type="url" defaultValue={business?.socials?.[key]} />)}
        </fieldset>
      </FormSection>
    </SaveForm>
  </PageBody>
}

function LogoEditor({ logo, loading }: { logo: string | null; loading: boolean }) {
  const { businessId } = useWorkspace()
  const setLogo = useAction(api.workspace.settings.setLogo)
  const input = useRef<HTMLInputElement>(null)
  const run = useRunAction()
  const [busy, setBusy] = useState<"upload" | "remove">()
  async function update(file?: File) {
    if (file && file.size > 2 * 1024 * 1024) { toast.error("Choose a logo up to 2 MB."); return }
    setBusy(file ? "upload" : "remove")
    try {
      if (await run(async () => {
        await setLogo({ businessId, bytes: await file?.arrayBuffer() })
        return true
      })) toast.success(file ? "Logo uploaded." : "Logo removed.")
    } finally {
      setBusy(undefined)
      if (input.current) input.current.value = ""
    }
  }
  return <section className={cn(panel, loading && loadingFormClassName)} inert={loading}>
    <div className="flex flex-wrap items-center gap-4">
    {loading ? <Skeleton className="size-16 rounded-xl" /> : logo ? (
      // eslint-disable-next-line @next/next/no-img-element -- logo is served by the workspace's Convex deployment
      <img className="size-16 rounded-xl border border-edge bg-card object-contain" src={logo} alt="Current business logo" />
    ) : <span aria-hidden className="grid size-16 place-items-center rounded-xl border border-dashed border-edge bg-muted/40 text-xs text-muted-foreground">Logo</span>}
    <div className="min-w-0 flex-1"><PanelHeading title="Business logo" description="PNG, JPEG, or WebP, up to 2 MB." /></div>
    <div className="flex flex-wrap gap-2">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
        onChange={event => { const file = event.target.files?.[0]; if (file) void update(file) }} />
      <Button size="md" variant="outline" onClick={() => input.current?.click()} disabled={!!busy} loading={busy === "upload"} loadingText="Uploading…">Upload logo</Button>
      {logo && <Button size="md" variant="ghost" onClick={() => update()} disabled={!!busy} loading={busy === "remove"} loadingText="Removing…">Remove logo</Button>}
    </div>
    </div>
  </section>
}
