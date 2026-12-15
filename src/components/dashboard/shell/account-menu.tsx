"use client"

import {
  IconBolt,
  IconDiamond,
  IconExternalLink,
  IconGift,
  IconLogout,
  IconMail,
  IconSettings,
  IconSun,
  IconUserCircle,
  type Icon,
} from "@tabler/icons-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type ReactNode, type RefObject } from "react"

import { MarketingThemeToggle } from "@/components/common/marketing-theme-toggle"
import { ProfileAvatar } from "@/components/ui/avatar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { authClient } from "@/lib/auth-client"
import { MARKETING_ORIGIN } from "@/lib/site-urls"
import { cn } from "@/lib/utils"

import type { PlanKey } from "../../../../convex/lib/plans"
import { ROLE_LABELS } from "../../../../convex/core/permissions"
import { planNames } from "../billing/plan-checkout"
import { useRunAction, useWorkspace } from "../kit/workspace"
import { TrialIcon } from "./sidebar-plan"

// Placeholders until the referrals page and a changelog exist.
const REFERRALS_HREF = "/dashboard/referrals"
const WHATS_NEW_HREF = `${MARKETING_ORIGIN}/blog`

const popoverInset = 6

const rowClassName =
  "flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 text-left text-foreground outline-none hover:bg-muted/70"

export function AccountMenu({
  anchor,
  profileImage,
}: {
  anchor: RefObject<HTMLElement | null>
  profileImage?: string | null
}) {
  const { member, can, entitlements } = useWorkspace()
  const router = useRouter()
  const run = useRunAction()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  const trial = entitlements.plan === "trial"
  const plan = planNames[entitlements.plan as PlanKey] ?? entitlements.plan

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
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label="Account menu"
          className="size-9 shrink-0 cursor-pointer rounded-lg ring-1 ring-primary ring-offset-2 ring-offset-background"
        >
          <ProfileAvatar
            seed={member.userId}
            src={profileImage}
            className="size-full rounded-lg after:hidden"
            aria-hidden="true"
          />
        </PopoverTrigger>

        <PopoverContent
          anchor={anchor}
          align="end"
          alignOffset={popoverInset}
          sideOffset={popoverInset}
          collisionAvoidance={{ side: "none", align: "shift" }}
          className="w-[min(20rem,calc(100vw-2rem))] gap-0 rounded-[1.125rem] bg-muted p-1 text-sm
                     shadow-[0_2px_6px_rgb(0_0_0/6%),0_16px_40px_-12px_rgb(0_0_0/14%)] motion-reduce:animate-none"
        >
          <div className="overflow-hidden rounded-[0.875rem] border border-border bg-popover dark:bg-card">
            <header className="flex items-center gap-3 px-3 py-3">
              <ProfileAvatar
                seed={member.userId}
                src={profileImage}
                className="size-11 shrink-0 rounded-[0.625rem] after:rounded-[inherit]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-medium text-foreground">{member.name}</p>
                  <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs text-primary">
                    {ROLE_LABELS[member.role]}
                  </span>
                </div>
                <p className="truncate text-muted-foreground">{member.email}</p>
              </div>
            </header>

            <MenuGroup>
              <MenuLink href="/dashboard/settings/profile" icon={IconUserCircle} onNavigate={close}>
                Your profile
              </MenuLink>
              <MenuLink href="/dashboard/settings" icon={IconSettings} onNavigate={close}>
                Settings
              </MenuLink>
              <div className="flex min-h-10 items-center gap-3 rounded-xl py-1 pr-1 pl-2.5">
                <RowIcon icon={IconSun} />
                <span className="flex-1">Appearance</span>
                <MarketingThemeToggle />
              </div>
            </MenuGroup>

            <MenuGroup>
              {can("billing.view") && (
                <MenuLink href="/dashboard/billing" icon={IconDiamond} onNavigate={close}>
                  <span className="flex-1">Plan</span>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-lg py-0.75 pr-2.5 pl-1.5 text-[0.8125rem] font-medium text-primary-foreground",
                      trial
                        ? "bg-[linear-gradient(to_right,rgba(255,84,0,0.5),#ff5400)]"
                        : "bg-linear-to-r from-primary/65 to-primary",
                    )}
                  >
                    {trial ? <TrialIcon /> : <IconBolt aria-hidden className="size-4 shrink-0 fill-current" stroke={1.5} />}
                    {plan}
                  </span>
                </MenuLink>
              )}
              <MenuLink href={REFERRALS_HREF} icon={IconGift} onNavigate={close}>
                Referrals
              </MenuLink>
            </MenuGroup>

            <MenuGroup>
              <a
                href={WHATS_NEW_HREF}
                target="_blank"
                rel="noreferrer"
                onClick={close}
                className={rowClassName}
              >
                <RowIcon icon={IconMail} />
                <span className="flex-1">What’s new?</span>
                <IconExternalLink aria-hidden stroke={1.5} className="size-4.5 shrink-0 text-muted-foreground" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </MenuGroup>
          </div>

          <div className="px-1.5 pt-1 pb-0.5">
            <button type="button" onClick={signOut} className={cn(rowClassName, "hover:bg-background/75")}>
              <RowIcon icon={IconLogout} />
              Log out
            </button>
          </div>
        </PopoverContent>
      </Popover>

    </>
  )
}

function MenuGroup({ children }: { children: ReactNode }) {
  return <div className="flex flex-col border-t border-border p-1.5">{children}</div>
}

function MenuLink({
  href,
  icon,
  onNavigate,
  children,
}: {
  href: string
  icon: Icon
  onNavigate: () => void
  children: ReactNode
}) {
  return (
    <Link href={href} onClick={onNavigate} className={rowClassName}>
      <RowIcon icon={icon} />
      {children}
    </Link>
  )
}

function RowIcon({ icon: Icon }: { icon: Icon }) {
  return <Icon aria-hidden stroke={1.5} className="size-5 shrink-0 text-muted-foreground" />
}
