"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useRef, useState } from "react"

import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { ProfileAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { authClient } from "@/lib/auth-client"
import { cn } from "@/lib/utils"

import { useRunAction, useWorkspace } from "../kit/workspace"
import { DashboardSearch } from "./dashboard-search"
import { NotificationBell } from "./notification-bell"
import { SidebarCreateMenu } from "./sidebar-actions"
import { Separator } from "@/components/ui/separator"

export function DashboardHeader({ profileImage }: { profileImage?: string | null }) {
  const headerRef = useRef<HTMLElement>(null)

  return (
    <header
      ref={headerRef}
      className={cn(
        "grid h-14 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 px-1",
        "md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] md:gap-3 md:px-2",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href="/dashboard"
          aria-label="Dashboard home"
          className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Image
            src="/assets/culio-wordmark.svg"
            alt=""
            width={90}
            height={32}
            className="h-8 w-auto"
          />
        </Link>
      </div>

      <DashboardSearch />

      <div className="flex items-center justify-self-end gap-1 sm:gap-2">
        <SidebarCreateMenu mobile />
        <NotificationBell anchor={headerRef} />
        <HelpMenu />
        <Separator orientation="vertical" className="my-2.5 ml-0.5 mr-1" />
        <AccountMenu profileImage={profileImage} />
      </div>
    </header>
  )
}

function HelpMenu() {
  const run = useRunAction()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Help"
        render={
          <Button
            variant="secondary"
          />
        }
      >
        <svg viewBox="0 0 24 24" className="size-5.5" aria-hidden="true">
          <use href="/assets/icons/top-bar/help.svg#icon" />
        </svg>
        <span className="hidden lg:inline">Help</span>
      </PopoverTrigger>

      <PopoverContent>
        {pathname === "/dashboard"
          ? <a href="#setup" onClick={() => setOpen(false)}>Setup guide</a>
          : <Link href="/dashboard#setup" onNavigate={() => setOpen(false)}>Setup guide</Link>}
        <Link href="/contact">Contact support</Link>
        <button className="text-left" onClick={() => run(openCulioSetupBooking)}>
          Book setup call
        </button>
      </PopoverContent>
    </Popover>
  )
}

function AccountMenu({ profileImage }: { profileImage?: string | null }) {
  const { member, business } = useWorkspace()
  const router = useRouter()
  const run = useRunAction()
  const [profileOpen, setProfileOpen] = useState(false)

  function signOut() {
    return run(async () => {
      const result = await authClient.signOut()
      if (result.error) throw Error()

      router.replace("/sign-in")
      router.refresh()
    })
  }

  return (
    <>
      <Popover>
        <PopoverTrigger
          aria-label="User menu"
          className={cn(
            "size-9 shrink-0 rounded-lg ring-1 ring-primary ring-offset-2 ring-offset-background",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          )}
        >
          <ProfileAvatar
            seed={member.userId}
            src={profileImage}
            className="size-full rounded-lg after:hidden"
            aria-hidden="true"
          />
        </PopoverTrigger>

        <PopoverContent>
          <button className="text-left" onClick={() => setProfileOpen(true)}>
            Profile
          </button>
          <button className="text-left" onClick={signOut}>
            Sign out
          </button>
        </PopoverContent>
      </Popover>

      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent>
          <DialogTitle>{member.name}</DialogTitle>
          <p>{member.email}</p>
          <p>
            {member.role} at {business.name}
          </p>
        </DialogContent>
      </Dialog>
    </>
  )
}
