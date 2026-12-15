"use client"

import { useRef, useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useRunAction, useWorkspace } from "../kit/workspace"

export function CreditDialog({ open, onOpenChange, packs, canGrant }: {
  open: boolean; onOpenChange: (value: boolean) => void; packs: readonly { id: string; credits: number }[]; canGrant: boolean
}) {
  const { businessId } = useWorkspace()
  const [pack, setPack] = useState("medium")
  const [amount, setAmount] = useState("100")
  const [busy, setBusy] = useState(false)
  const request = useRef<{ amount: number; id: string } | null>(null)
  const grant = useMutation(api.plans.mutations.devGrantCredits)
  const run = useRunAction()
  const count = packs.find(item => item.id === pack)?.credits
  const email = "mailto:contact@culio.co?subject=" + encodeURIComponent("SMS credits for Culio") +
    "&body=" + encodeURIComponent(count ? "I'd like information about adding " + count + " SMS credits to my workspace." : "I'd like to add SMS credits to my workspace.")

  return <Dialog open={open} onOpenChange={value => { if (!busy) onOpenChange(value) }}>
    <DialogContent className="sm:max-w-md">
      <DialogTitle>Add SMS credits</DialogTitle>
      <DialogDescription>Choose an example pack and contact Culio for pricing and availability.</DialogDescription>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Example credit packs</legend>
        {packs.map(item => <label key={item.id}
          className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-edge bg-card p-3 text-sm transition-colors hover:bg-muted/30 has-checked:border-primary/40 has-checked:bg-primary/5">
          <span className="flex items-center gap-2.5 font-medium tabular-nums"><input type="radio" name="sms-pack" value={item.id} className="size-4 accent-primary"
            checked={pack === item.id} onChange={() => setPack(item.id)} />{item.credits.toLocaleString()} credits</span>
          <span className="text-xs text-muted-foreground">Contact for pricing</span>
        </label>)}
      </fieldset>
      <a className={buttonVariants({ size: "md", className: "w-full" })} href={email}>Contact us to add credits</a>
      {canGrant && <form className="grid gap-2 rounded-xl border border-dashed border-edge bg-muted/30 p-3" method="post" onSubmit={async event => {
        event.preventDefault()
        if (busy) return
        const credits = Number(amount)
        request.current = request.current?.amount === credits ? request.current : { amount: credits, id: crypto.randomUUID() }
        const { id } = request.current
        setBusy(true)
        try {
          const success = await run(async () => { await grant({ businessId, amount: credits, requestId: id }); return true })
          if (success) {
            request.current = null
            toast.success("Test credits added.")
            onOpenChange(false)
          }
        } finally { setBusy(false) }
      }}>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-medium">Sandbox credits
            <Input type="number" min={1} max={1000} step={1} required value={amount} onChange={event => setAmount(event.target.value)} className="bg-card font-normal" />
          </label>
          <Button size="md" type="submit" variant="outline" loading={busy} loadingText="Granting…">Grant test credits</Button>
        </div>
      </form>}
    </DialogContent>
  </Dialog>
}
