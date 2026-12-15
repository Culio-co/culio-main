"use client"

import { useAction, useMutation } from "convex/react"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { ROLE_LABELS } from "../../../../convex/core/permissions"
import { PageBody, PageHeader, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { ListSkeleton } from "@/components/dashboard/kit/states"
import { ProfileAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { field, FormSection, panel, PanelHeading, SaveForm, TextField } from "./forms"

export function AccountProfileSettings() {
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.workspace.profile.get, {})
  const save = useMutation(api.workspace.profile.update)
  if (!data) return <PageBody><PageHeader title="Your profile" /><ListSkeleton label="Loading your profile…" /></PageBody>
  return <PageBody>
    <PageHeader title="Your profile" description="Your personal details. Your team sees this name on activity and assignments." />
    <PhotoEditor image={data.image} />
    <SaveForm key={businessId} title="Personal details" success="Profile saved." save={form => save({ businessId, name: field(form, "name") })}>
      <FormSection title="Name" description="How you appear across Culio.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Full name" name="name" required maxLength={80} autoComplete="name" defaultValue={data.name} />
        </div>
      </FormSection>
      <FormSection title="Account" description="The email you sign in with and your role in this workspace.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Email" name="email" type="email" readOnly disabled defaultValue={data.email} />
          <TextField label={`Role at ${data.businessName}`} name="role" readOnly disabled defaultValue={ROLE_LABELS[data.role]} />
        </div>
      </FormSection>
    </SaveForm>
  </PageBody>
}

function PhotoEditor({ image }: { image: string | null }) {
  const { businessId, member } = useWorkspace()
  const setPhoto = useAction(api.workspace.profile.setPhoto)
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const run = useRunAction()
  const [busy, setBusy] = useState<"upload" | "remove">()
  async function update(file?: File) {
    if (file && file.size > 2 * 1024 * 1024) { toast.error("Choose a photo up to 2 MB."); return }
    setBusy(file ? "upload" : "remove")
    try {
      if (await run(async () => {
        await setPhoto({ businessId, bytes: await file?.arrayBuffer() })
        return true
      })) {
        toast.success(file ? "Photo uploaded." : "Photo removed.")
        // The header avatar comes from the server-rendered layout.
        router.refresh()
      }
    } finally {
      setBusy(undefined)
      if (input.current) input.current.value = ""
    }
  }
  return <section className={panel}>
    <div className="flex flex-wrap items-center gap-4">
      <ProfileAvatar seed={member.userId} src={image} className="size-16 shrink-0 rounded-xl after:rounded-[inherit]" />
      <div className="min-w-0 flex-1"><PanelHeading title="Profile photo" description="PNG, JPEG, or WebP, up to 2 MB." /></div>
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
          onChange={event => { const file = event.target.files?.[0]; if (file) void update(file) }} />
        <Button size="md" variant="outline" onClick={() => input.current?.click()} disabled={!!busy} loading={busy === "upload"} loadingText="Uploading…">{image ? "Change photo" : "Upload photo"}</Button>
        {image && <Button size="md" variant="ghost" onClick={() => update()} disabled={!!busy} loading={busy === "remove"} loadingText="Removing…">Remove photo</Button>}
      </div>
    </div>
  </section>
}
