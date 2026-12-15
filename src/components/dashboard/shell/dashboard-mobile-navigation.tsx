"use client"

import { IconDots } from "@tabler/icons-react"
import { useMutation } from "convex/react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { isActive, navigation } from "@/lib/dashboard/nav"
import { cn } from "@/lib/utils"

import { api } from "../../../../convex/_generated/api"
import { useRunAction, useWorkspace } from "../kit/workspace"
import { SidebarNavigationIcon, sidebarToolColor } from "./sidebar-icons"
import { SidebarNavigation } from "./sidebar-navigation"
import { SidebarPlan } from "./sidebar-plan"
import { SidebarWorkspaceSwitcher, type BusinessSummary } from "./sidebar-workspace-switcher"

const mobileSections = ["Home", "Inbox", "Contacts", "Campaigns"]
const inboxHref = "/dashboard/inbox"

type DashboardMobileNavigationProps = {
  businesses: BusinessSummary[]
  billingNoticesAvailable?: boolean
  inboxLabel?: string
}

export function DashboardMobileNavigation({
  businesses,
  billingNoticesAvailable,
  inboxLabel,
}: DashboardMobileNavigationProps) {
  const { can } = useWorkspace()
  const pathname = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  const [addBusinessOpen, setAddBusinessOpen] = useState(false)

  const mainItems = navigation.filter(
    ({ label, permission }) => mobileSections.includes(label) && (!permission || can(permission)),
  )

  function closeMore() {
    setMoreOpen(false)
  }

  return (
    <>
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <nav
          aria-label="Mobile workspace"
          className="mt-1 flex shrink-0 items-stretch rounded-xl bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {mainItems.map(({ href, label, icon }) => {
            const active = isActive(pathname, href)
            const isInbox = href === inboxHref
            const toolColor = sidebarToolColor(label)

            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={isInbox ? inboxLabel : undefined}
                className={cn(
                  "flex min-h-(--dashboard-nav-height) min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs",
                  "aria-[current=page]:font-semibold",
                  toolColor,
                  toolColor
                    ? "hover:text-foreground aria-[current=page]:bg-(--sidebar-tool-color)/15 aria-[current=page]:text-foreground"
                    : "aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary",
                )}
              >
                <SidebarNavigationIcon
                  label={label}
                  fallback={icon}
                  className={cn(
                    "block size-4.75",
                    active && !toolColor ? "text-primary" : "text-muted-foreground",
                  )}
                />
                {label}
              </Link>
            )
          })}

          <SheetTrigger className="flex min-h-(--dashboard-nav-height) min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-xs">
            <IconDots className="size-4.75" aria-hidden />
            More
          </SheetTrigger>
        </nav>

        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetTitle>More sections</SheetTitle>
          <div className="grid gap-3">
            <SidebarWorkspaceSwitcher
              businesses={businesses}
              billingNoticesAvailable={billingNoticesAvailable}
              onAdd={() => setAddBusinessOpen(true)}
              onNavigate={closeMore}
            />
            <SidebarNavigation
              inboxLabel={inboxLabel}
              exclude={mainItems.map(({ href }) => href)}
              onNavigate={closeMore}
            />
            <SidebarPlan />
          </div>
        </SheetContent>
      </Sheet>

      <AddBusinessDialog open={addBusinessOpen} onOpenChange={setAddBusinessOpen} />
    </>
  )
}

function AddBusinessDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { business, businessId } = useWorkspace()
  const router = useRouter()
  const run = useRunAction()
  const addBusiness = useMutation(api.workspace.mutations.addBusiness)
  const [name, setName] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    setSaving(true)
    try {
      await run(async () => {
        await addBusiness({ businessId, name })
        onOpenChange(false)
        router.replace("/dashboard")
        router.refresh()
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Add business</DialogTitle>
        <form className="grid gap-3" onSubmit={submit}>
          <label>
            Business name
            <input
              required
              maxLength={120}
              value={name}
              className="block w-full rounded border p-2"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <p className="text-sm text-muted-foreground">
            Uses the location, time zone and currency of {business.name}.
          </p>
          <Button size="md" type="submit" loading={saving} loadingText="Creating…" disabled={!name.trim()}>
            Create business
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
