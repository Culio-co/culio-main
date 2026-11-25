"use client"

import { useState, type FormEvent } from "react"
import { useMutation } from "convex/react"
import { ConvexError } from "convex/values"
import Link from "next/link"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import { useWorkspace, useUpgradeGate } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
        upgrade({
          message,
          recommendedPlan: typeof data.recommendedPlan === "string" ? data.recommendedPlan : undefined,
        })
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" showCloseButton={!saving}>
        <DialogTitle>Add contact</DialogTitle>
        <DialogDescription>
          Enter the customer’s details. Only a phone number is required.
        </DialogDescription>
        <form className="grid gap-4" onSubmit={save}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              First name
              <Input name="firstName" autoComplete="given-name" />
            </label>
            <label className="grid gap-1 text-sm">
              Last name
              <Input name="lastName" autoComplete="family-name" />
            </label>
            <label className="grid gap-1 text-sm">
              Phone
              <Input
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                placeholder={business.country === "GH" ? "+233" : undefined}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Email
              <Input name="email" type="email" autoComplete="email" />
            </label>
          </div>
          <label className="grid gap-1 text-sm">
            Preferred service
            <Input name="service" />
          </label>
          <label className="grid gap-1 text-sm">
            Consent
            <select
              className="h-9 rounded border bg-background px-2"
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
            <label className="grid gap-1 text-sm">
              Consent source
              <select
                className="h-9 rounded border bg-background px-2"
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
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Add contact
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
