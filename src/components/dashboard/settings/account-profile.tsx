"use client"

import { useAction, useMutation } from "convex/react"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { ROLE_LABELS } from "../../../../convex/core/permissions"
import { LineSkeleton, loadingFormClassName, PageBody, PageHeader, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { ProfileAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { field, FormSection, panel, PanelHeading, SaveForm, TextField } from "./forms"

export function AccountProfileSettings() {
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.workspace.profile.get, {})
  const save = useMutation(api.workspace.profile.update)
  // Until the values arrive, the same cards show with bars in place of the photo and controls.
  return <PageBody>
    <PageHeader title="Your profile" description="Your personal details. Your team sees this name on activity and assignments." />
    <PhotoEditor image={data?.image ?? null} loading={!data} />
    <SaveForm key={`${businessId}:${!data}`} title="Personal details" loading={!data} success="Profile saved." save={form => save({ businessId, name: field(form, "name") })}>
      <FormSection title="Name" description="How you appear across Culio.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Full name" name="name" required maxLength={80} autoComplete="name" defaultValue={data?.name} />
        </div>
      </FormSection>
      <FormSection title="Account" description="The email you sign in with and your role in this workspace.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Email" name="email" type="email" readOnly disabled defaultValue={data?.email} />
          <TextField label={data ? `Role at ${data.businessName}` : <span className="flex items-center gap-1">Role at <LineSkeleton bar="w-20" /></span>} name="role" readOnly disabled defaultValue={data && ROLE_LABELS[data.role]} />
        </div>
      </FormSection>
    </SaveForm>
  </PageBody>
}

function PhotoEditor({ image, loading }: { image: string | null; loading: boolean }) {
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
  return <section className={cn(panel, loading && loadingFormClassName)} inert={loading}>
    <div className="flex flex-wrap items-center gap-4">
      {loading ? <Skeleton className="size-16 shrink-0 rounded-xl" /> : <ProfileAvatar seed={member.userId} src={image} className="size-16 shrink-0 rounded-xl after:rounded-[inherit]" />}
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
