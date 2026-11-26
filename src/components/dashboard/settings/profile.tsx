"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import { useAction, useMutation } from "convex/react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { PageHeader, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { field, panel, SaveForm, TextField } from "./forms"

export function ProfileSettings() {
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.workspace.settings.get, {})
  const save = useMutation(api.workspace.settings.updateBusiness)
  if (!data) return <ListSkeleton label="Loading business profile…" />
  const { business, logo } = data
  const socialKeys = Object.keys(business.socials ?? {})
  for (const key of ["Instagram", "Facebook", "LinkedIn", "TikTok", "X"]) {
    if (socialKeys.length < 12 && !socialKeys.some(existing => existing.toLowerCase() === key.toLowerCase())) socialKeys.push(key)
  }
  return <div className="space-y-4">
    <PageHeader title="Business profile" />
    <SaveForm key={businessId} save={form => save({
      businessId, name: field(form, "name"), industry: field(form, "industry"), country: field(form, "country"),
      city: field(form, "city"), timezone: field(form, "timezone"), currency: field(form, "currency"),
      website: field(form, "website"), brandColor: field(form, "brandColor"),
      socials: Object.fromEntries(socialKeys.map(key => [key, field(form, "social_" + key)])),
    })}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Business name" name="name" required maxLength={120} defaultValue={business.name} />
        <TextField label="Industry" name="industry" maxLength={120} defaultValue={business.industry} />
        <TextField label="Country code" name="country" required maxLength={2} placeholder="GH" defaultValue={business.country} />
        <TextField label="City" name="city" required defaultValue={business.city} />
        <TextField label="Time zone" name="timezone" required placeholder="Africa/Accra" defaultValue={business.timezone} />
        <TextField label="Currency code" name="currency" required maxLength={3} placeholder="GHS" defaultValue={business.currency} />
        <TextField label="Website" name="website" type="url" defaultValue={business.website} />
        <TextField label="Brand color" name="brandColor" maxLength={7} placeholder="#FF742E" defaultValue={business.brandColor} />
      </div>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Social links</legend>
        {socialKeys.map(key => <TextField key={key} label={key[0].toUpperCase() + key.slice(1)} name={"social_" + key}
          type="url" defaultValue={business.socials?.[key]} />)}
      </fieldset>
    </SaveForm>
    <LogoEditor key={businessId} logo={logo} />
  </div>
}

function LogoEditor({ logo }: { logo: string | null }) {
  const { businessId } = useWorkspace()
  const setLogo = useAction(api.workspace.settings.setLogo)
  const input = useRef<HTMLInputElement>(null)
  const run = useRunAction()
  const [busy, setBusy] = useState(false)
  async function update(file?: File) {
    if (file && file.size > 2 * 1024 * 1024) { toast.error("Choose a logo up to 2 MB."); return }
    setBusy(true)
    try {
      if (await run(async () => {
        await setLogo({ businessId, bytes: await file?.arrayBuffer() })
        return true
      })) toast.success(file ? "Logo uploaded." : "Logo removed.")
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ""
    }
  }
  return <section className={panel}>
    <div><h2 className="font-semibold">Business logo</h2><p className="text-sm text-muted-foreground">PNG, JPEG, or WebP, up to 2 MB.</p></div>
    {logo && (
      // eslint-disable-next-line @next/next/no-img-element -- logo is served by the workspace's Convex deployment
      <img className="size-20 rounded border object-contain" src={logo} alt="Current business logo" />
    )}
    <div className="flex flex-wrap gap-2">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
        onChange={event => { const file = event.target.files?.[0]; if (file) void update(file) }} />
      <Button variant="outline" onClick={() => input.current?.click()} disabled={busy}>Upload logo</Button>
      {logo && <Button variant="outline" onClick={() => update()} disabled={busy}>Remove logo</Button>}
    </div>
  </section>
}
