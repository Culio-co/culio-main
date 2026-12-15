"use client"

import { selectClassName } from "@/components/dashboard/kit"
import { cn } from "@/lib/utils"
import { useState, type FormEvent } from "react"
import { useMutation } from "convex/react"
import { ConvexError } from "convex/values"
import Link from "next/link"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import { useWorkspace, useUpgradeGate, upgradeReason } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { StackedInput } from "@/components/ui/stacked-input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { consentOptions } from "./filters"

export function AddContact({ onClose }: { onClose: () => void }) {
  const { businessId, business } = useWorkspace()
  const create = useMutation(api.contacts.mutations.create)
  const upgrade = useUpgradeGate()
  const [consent, setConsent] = useState<Doc<"contacts">["consent"]["status"]>("unknown")
  const [source, setSource] = useState("manual")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [existing, setExisting] = useState<string>()

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const read = (key: string) => String(form.get(key) ?? "").trim() || undefined
    setError("")
    setExisting(undefined)
    setSaving(true)
    try {
      await create({
        businessId,
        phone: read("phone") ?? "",
        fields: {
          firstName: read("firstName"),
          lastName: read("lastName"),
          email: read("email"),
          preferredService: read("service"),
        },
        consent: consent === "unknown" ? undefined : { status: consent, source },
      })
      toast.success("Contact added")
      onClose()
    } catch (cause) {
      const data = cause instanceof ConvexError && typeof cause.data === "object" ? cause.data : null
      const message =
        typeof data?.message === "string" ? data.message : "Unable to add contact. Please try again."
      if (data?.code === "PLAN_LIMIT") {
        onClose()
        upgrade(upgradeReason(message, data))
      } else {
        setError(message)
        if (data?.code === "CONFLICT" && typeof data.contactId === "string") setExisting(data.contactId)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" showCloseButton={!saving}
        render={<form onSubmit={save} />}
        footer={
          <DialogFooter>
            <Button size="md" type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button size="md" type="submit" loading={saving} loadingText="Adding…">
              Add contact
            </Button>
          </DialogFooter>
        }
      >
        <DialogTitle>Add a contact</DialogTitle>
        <DialogDescription>
          Save their details now so your system picks it up. Only a phone number is required.
        </DialogDescription>
        <div className="grid gap-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <StackedInput name="firstName" label="First name" autoComplete="given-name" placeholder="Ama" />
            <StackedInput name="lastName" label="Last name" autoComplete="family-name" placeholder="Mensah" />
            <StackedInput
              name="phone"
              label={<>Phone number <span className="text-destructive">*</span></>}
              type="tel"
              autoComplete="tel"
              required
              placeholder={business.country === "GH" ? "+233 24 000 0000" : "+1 555 000 0000"}
            />
            <StackedInput name="email" label={<>Email <span className="text-muted-foreground">(Optional)</span></>} type="email" autoComplete="email" placeholder="example@culio.co" />
          </div>
          <StackedInput name="service" label={<>Preferred service <span className="text-muted-foreground">(Optional)</span></>} placeholder="Facial, haircut, delivery…" />
          <label className="grid gap-1.5 text-sm">
            <span className="text-muted-foreground">Marketing consent</span>
            <select
              className={cn(selectClassName, "h-9")}
              value={consent}
              onChange={(event) => setConsent(event.target.value as typeof consent)}
            >
              {Object.entries(consentOptions).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {consent !== "unknown" && (
            <label className="grid gap-1.5 text-sm">
              <span className="text-muted-foreground">Consent source</span>
              <select
                className={cn(selectClassName, "h-9")}
                value={source}
                onChange={(event) => setSource(event.target.value)}
              >
                <option value="manual">Manual</option>
                <option value="in_person">In person</option>
                <option value="phone">Phone call</option>
                <option value="website">Website</option>
                <option value="written">Written permission</option>
              </select>
            </label>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {existing && (
            <Link href={deepLinks.contact(existing)} className="w-fit text-sm font-medium underline">
              Open existing contact
            </Link>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
