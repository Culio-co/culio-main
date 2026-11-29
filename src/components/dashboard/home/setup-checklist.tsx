"use client"

import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { cn } from "@/lib/utils"
import { IconArrowRight, IconCheck, IconChevronUp } from "@tabler/icons-react"
import type { FunctionReturnType } from "convex/server"
import { motion, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useEffect, useId, useState } from "react"
import type { api } from "../../../../convex/_generated/api"
import type { Permission } from "../../../../convex/core/permissions"
import { useWorkspace } from "../kit/workspace"

type SetupProgress = FunctionReturnType<typeof api.home.queries.setup>
type StepKey = keyof SetupProgress

const steps = [
  { key: "profile", title: "Complete your business profile", description: "Add details and a time zone.", action: "Edit profile", href: "/dashboard/settings/business", permission: "settings.manage" },
  { key: "channel", title: "Connect a live channel", description: "Message customers on WhatsApp.", action: "Connect WhatsApp", href: deepLinks.whatsapp, permission: "channels.manage" },
  { key: "contacts", title: "Import contacts", description: "Upload your customer list.", action: "Upload contacts", href: deepLinks.importContacts, permission: "contacts.edit" },
  { key: "launch", title: "Launch your first campaign", description: "Send an offer or a follow-up.", action: "Create campaign", href: deepLinks.campaign(), permission: "campaigns.manage" },
  { key: "team", title: "Invite a team member", description: "Give a teammate access.", action: "Invite teammate", href: deepLinks.invite, permission: "team.manage" },
  { key: "review", title: "Add a review request automation", description: "Send automatic review requests.", action: "Set up review requests", href: deepLinks.automation("review_request"), permission: "automations.manage" },
] as const satisfies ReadonlyArray<{ key: StepKey; title: string; description: string; action: string; href: string; permission: Permission }>

const slide = { type: "spring", visualDuration: 0.3, bounce: 0 } as const
const rowClass = "relative z-10 flex min-w-0 items-center gap-2 rounded-[inherit] px-3 py-2.5 @min-[22rem]:gap-3 @min-[22rem]:px-3.5"

export function SetupChecklist({ progress }: { progress: SetupProgress }) {
  const [open, setOpen] = useState(false)
  const doneCount = steps.filter(step => progress[step.key]).length

  useEffect(() => {
    function syncSetupLink() {
      setOpen(window.location.hash === "#setup")
    }
    syncSetupLink()
    window.addEventListener("hashchange", syncSetupLink)
    return () => window.removeEventListener("hashchange", syncSetupLink)
  }, [])

  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next && window.location.hash === "#setup") {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search)
    }
  }

  return (
    <div className="absolute right-4 bottom-4 z-40 md:right-6">
      <Popover modal open={open} onOpenChange={changeOpen} triggerId="setup">
        <PopoverTrigger id="setup" className="group pointer-events-auto inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-border bg-card p-2 pr-4 text-sm font-medium text-card-foreground shadow-[0_2px_5px_-2px_#0002,0_8px_24px_-8px_#0003] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
          <SetupProgressRing done={doneCount} total={steps.length} />
          Get set up
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
            <span aria-hidden="true">{doneCount}/{steps.length}</span>
            <span className="sr-only">{doneCount} of {steps.length} complete</span>
          </span>
          <IconChevronUp aria-hidden="true" className="size-4 text-muted-foreground group-data-popup-open:rotate-180 motion-safe:transition-transform" />
        </PopoverTrigger>
        <PopoverContent backdrop side="top" align="end" sideOffset={8} aria-labelledby="setup-title"
          className="@container max-h-[min(var(--available-height),70dvh)] w-[min(26.25rem,calc(100vw-2rem))] gap-0 overflow-y-auto overscroll-contain rounded-(--card-radius) bg-card p-(--inset) ring-0 [--card-radius:1.125rem] [--inset:0.375rem] motion-reduce:animate-none">
          <PopoverTitle id="setup-title" className="px-3 py-2 text-sm font-medium">Workspace setup</PopoverTitle>
          <SetupSteps progress={progress} />
        </PopoverContent>
      </Popover>
    </div>
  )
}

function SetupSteps({ progress }: { progress: SetupProgress }) {
  const { can } = useWorkspace()
  const id = useId()
  const reducedMotion = useReducedMotion()
  const [hovered, setHovered] = useState<StepKey>()
  const [focused, setFocused] = useState<StepKey>()
  const current = steps.find(step => !progress[step.key])?.key
  const highlighted = focused ?? hovered ?? current

  return (
    <ol className="isolate flex flex-col gap-1 rounded-(--list-radius) bg-muted/50 p-(--row-inset) ring-1 ring-foreground/5 [--list-radius:calc(var(--card-radius)-var(--inset))] [--row-inset:0.25rem] [--row-radius:calc(var(--list-radius)-var(--row-inset))]" onPointerLeave={() => setHovered(undefined)}>
      {steps.map((step, index) => {
        const done = progress[step.key]
        const isCurrent = current === step.key
        const active = highlighted === step.key
        const actionable = !done && can(step.permission)
        const stepContent = (
          <>
            <StepStatus done={done} current={isCurrent} />
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-medium", done && "text-muted-foreground line-through decoration-foreground/30")}>{step.title}</p>
              <p className="mt-0.5 text-sm text-pretty text-muted-foreground">{step.description}</p>
            </div>
          </>
        )

        return (
          <motion.li
            key={step.key}
            initial={reducedMotion ? false : { opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.14, delay: reducedMotion ? 0 : index * 0.018 }}
            aria-current={isCurrent && !actionable ? "step" : undefined}
            className="relative rounded-(--row-radius)"
            onPointerEnter={event => {
              if (event.pointerType !== "touch") setHovered(actionable ? step.key : undefined)
            }}
          >
            {active && (
              <motion.span
                aria-hidden="true"
                initial={false}
                layoutId={reducedMotion ? undefined : `${id}-highlight`}
                transition={slide}
                className="pointer-events-none absolute inset-0 rounded-[inherit] bg-background ring-1 ring-foreground/8"
              />
            )}
            {actionable ? (
              <Link
                href={step.href}
                title={step.action}
                aria-current={isCurrent ? "step" : undefined}
                className={cn("group focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring", rowClass)}
                onFocus={event => {
                  if (event.currentTarget.matches(":focus-visible")) setFocused(step.key)
                }}
                onBlur={() => setFocused(undefined)}
              >
                {stepContent}
                <IconArrowRight aria-hidden="true" className={cn(
                  "size-4 shrink-0 motion-safe:transition-[translate,color] motion-safe:duration-200 motion-safe:group-hover:translate-x-0.5",
                  active ? "text-foreground" : "text-muted-foreground",
                )} stroke={1.8} />
              </Link>
            ) : <div className={rowClass}>{stepContent}</div>}
          </motion.li>
        )
      })}
    </ol>
  )
}

function SetupProgressRing({ done, total }: { done: number; total: number }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 shrink-0 -rotate-90 fill-none stroke-[3]">
      <circle cx="12" cy="12" r="9" className="stroke-muted-foreground/20" />
      {done > 0 && <circle cx="12" cy="12" r="9" pathLength={total} strokeDasharray={`${done} ${total}`} strokeLinecap="round" className="stroke-primary" />}
    </svg>
  )
}

function StepStatus({ done, current }: { done: boolean; current: boolean }) {
  return (
    <>
      <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center">
        <span className={cn(
          "grid size-[1.125rem] place-items-center rounded-full border",
          done ? "border-success/25 bg-success/12 text-green-700 dark:text-success"
            : current ? "border-primary/30 bg-primary/12"
            : "border-foreground/15",
        )}>
          {done ? <IconCheck className="size-3" stroke={2.5} /> : current && <span className="size-2 rounded-full bg-primary" />}
        </span>
      </span>
      <span className="sr-only">{done ? "Complete" : "Incomplete"}</span>
    </>
  )
}
