"use client"

import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { IconArrowRight } from "@tabler/icons-react"
import Link from "next/link"
import { TRIAL_DAYS, type PlanKey } from "../../../../convex/lib/plans"
import { planNames } from "../billing/plan-checkout"
import { useWorkspace } from "../kit/workspace"

const dayMs = 86_400_000
const frequencyLabels = { monthly: "Monthly", annual: "Yearly", "five-year": "5 years" } as const

// Compact elapsed time, such as "1d ago", to fit the plan card.
function shortAgo(ms: number) {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(ms / dayMs)
  if (days < 30) return `${days}d ago`
  if (days < 365) return `${Math.floor(days / 30)}mo ago`
  return `${Math.floor(days / 365)}y ago`
}

export function SidebarPlan() {
  const { business, can, entitlements, now, usage } = useWorkspace()
  if (!can("billing.view")) return null

  const trial = entitlements.plan === "trial"
  const plan = planNames[entitlements.plan as PlanKey] ?? entitlements.plan
  const period = trial
    ? "Trial"
    : entitlements.billingFrequency && frequencyLabels[entitlements.billingFrequency]
  const trialEnd = entitlements.trialEndsAt ?? business.trialEndsAt
  const trialDuration =
    trialEnd > business.createdAt ? trialEnd - business.createdAt : TRIAL_DAYS * dayMs
  const days = Math.ceil(trialDuration / dayMs)
  const expired = now >= trialEnd
  const elapsed = Math.max(0, Math.min(trialDuration, now - (trialEnd - trialDuration)))
  const day = Math.min(days, Math.floor(elapsed / dayMs) + 1)
  const trialDetail = expired ? `Trial ended ${shortAgo(now - trialEnd)}` : `On day ${day} of ${days}`
  const limit = entitlements.limits.contacts
  const contactsUsed = usage.contactCount.toLocaleString("en")
  const contactsLabel =
    typeof limit === "number"
      ? `${contactsUsed} / ${limit.toLocaleString("en")} contacts`
      : `${contactsUsed} contacts${limit === null ? " · Unlimited" : ""}`

  return (
    <section
      aria-label="Plan and usage"
      className="space-y-2 rounded-xl bg-primary/10 px-5.25 py-3.5 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2 className="font-medium text-foreground">{trial ? plan : `${plan} Plan`}</h2>
        {period && (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-lg pl-1.5 pr-2.5 py-0.75 text-[0.8125rem] font-medium text-primary-foreground",
              trial
                ? "bg-[linear-gradient(to_right,rgba(255,84,0,0.5),#ff5400)]"
                : "bg-linear-to-r from-primary/65 to-primary",
            )}
          >
            {trial && <TrialIcon />}
            {period}
          </span>
        )}
      </div>
      {trial ? (
        <>
          <div className="space-y-1.5">
            <p className="text-[0.8125rem] text-primary">Free trial period</p>
            <PlanProgress
              value={elapsed}
              max={trialDuration}
              label="Trial period"
              detail={trialDetail}
            />
          </div>
          <p className="text-[0.8125rem] text-primary">{trialDetail}</p>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <p className="text-[0.8125rem] text-primary tabular-nums">{contactsLabel}</p>
            {typeof limit === "number" && limit > 0 && (
              <PlanProgress
                value={usage.contactCount}
                max={limit}
                label="Contacts used"
                detail={contactsLabel}
              />
            )}
          </div>
          <Link
            href="/dashboard/billing"
            className="flex min-h-8 items-center justify-center gap-1.5 rounded-md text-[0.8125rem] font-medium text-primary
                       hover:bg-primary/10"
          >
            View usage &amp; plan
            <IconArrowRight className="size-3.5 shrink-0" aria-hidden />
          </Link>
        </>
      )}
    </section>
  )
}

export function TrialIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className="size-4 shrink-0">
      <path
        d={
          "M14.4923 10.753C14.4957 10.8988 14.4512 11.0417 14.3656 11.1597" +
          "C14.2812 11.2801 14.1593 11.3691 14.0189 11.4131L12.8789 11.793" +
          "C12.5275 11.9089 12.2079 12.1053 11.9456 12.3664C11.6831 12.6276 11.4867 12.9475 11.3723 13.2997" +
          "L10.9723 14.433C10.9306 14.5691 10.8465 14.6882 10.7323 14.773" +
          "C10.6107 14.8566 10.4665 14.9008 10.3189 14.8997C10.1711 14.906 10.0253 14.8629 9.90453 14.7772" +
          "C9.78387 14.6915 9.69507 14.5681 9.65227 14.4263L9.27227 13.2864" +
          "C9.15793 12.9342 8.9614 12.6143 8.69893 12.353C8.4342 12.0935 8.11553 11.8955 7.7656 11.773" +
          "L6.62563 11.3997C6.49085 11.3521 6.37275 11.2664 6.28562 11.1531" +
          "C6.19732 11.0331 6.14841 10.8887 6.14563 10.7397C6.13931 10.5918 6.18239 10.446 6.26809 10.3253" +
          "C6.3538 10.2046 6.47724 10.1159 6.61895 10.0731L7.7656 9.69307" +
          "C8.12127 9.57813 8.44447 9.3804 8.70873 9.11613C8.973 8.85187 9.17073 8.5286 9.2856 8.173" +
          "L9.6656 7.04633C9.70447 6.90773 9.7872 6.7854 9.90133 6.69767" +
          "C10.0155 6.60995 10.155 6.56155 10.2989 6.55969C10.4423 6.56005 10.5828 6.5992 10.7056 6.673" +
          "C10.8269 6.75667 10.9199 6.87527 10.9723 7.013L11.3589 8.173" +
          "C11.4739 8.5286 11.6716 8.85187 11.9359 9.11613C12.2001 9.3804 12.5233 9.57813 12.8789 9.69307" +
          "L14.0123 10.093C14.1502 10.1382 14.2695 10.2271 14.3523 10.3463" +
          "C14.4426 10.4627 14.4919 10.6057 14.4923 10.753Z"
        }
      />
      <path
        d={
          "M7.82546 6.51302C7.8244 6.64371 7.785 6.7712 7.71206 6.87967C7.63327 6.987 7.5242 7.06827 7.3988 7.113" +
          "L6.55876 7.393C6.32413 7.4746 6.11023 7.6066 5.93209 7.77967" +
          "C5.75773 7.95687 5.62557 8.17107 5.54543 8.4064L5.25876 9.233" +
          "C5.21859 9.3608 5.13635 9.4712 5.02542 9.54633C4.91583 9.62286 4.78575 9.66467 4.65209 9.66633" +
          "C4.51544 9.66407 4.38279 9.61986 4.2721 9.53973C4.16724 9.45993 4.08836 9.35093 4.04542 9.22633" +
          "L3.7721 8.393C3.69189 8.15973 3.55967 7.94767 3.38543 7.773" +
          "C3.21433 7.59433 3.00116 7.4614 2.76542 7.38633L1.93209 7.10633" +
          "C1.80278 7.06567 1.69038 6.98373 1.61209 6.87306C1.55902 6.78993 1.52506 6.69607 1.51264 6.59822" +
          "C1.50021 6.5004 1.50964 6.40107 1.54026 6.30733C1.57086 6.21359 1.62188 6.12779 1.68964 6.05615" +
          "C1.7574 5.98451 1.8402 5.9288 1.93209 5.89302L2.76542 5.6197" +
          "C3.00122 5.53737 3.2154 5.40288 3.39201 5.22627C3.56862 5.04966 3.70309 4.83548 3.78542 4.59968" +
          "L4.05876 3.7797C4.09805 3.65681 4.17216 3.54794 4.2721 3.46634" +
          "C4.37829 3.38633 4.50597 3.33988 4.63876 3.333C4.77328 3.32938 4.90576 3.3666 5.01876 3.43969" +
          "C5.12997 3.51477 5.21594 3.62166 5.26542 3.74637L5.54543 4.59968" +
          "C5.62776 4.83548 5.76224 5.04966 5.93885 5.22627C6.11545 5.40288 6.32963 5.53737 6.56543 5.6197" +
          "L7.3988 5.90637C7.5234 5.94918 7.63093 6.03098 7.7054 6.13969" +
          "C7.78433 6.24809 7.8264 6.37894 7.82546 6.51302Z"
        }
      />
      <path
        d={
          "M11.6857 2.93972C11.6797 3.06127 11.6405 3.17886 11.5724 3.27972" +
          "C11.503 3.37479 11.4048 3.44493 11.2924 3.47972L10.879 3.61973" +
          "C10.7988 3.64744 10.7258 3.69305 10.6658 3.75311C10.6057 3.81317 10.5601 3.88608 10.5324 3.96637" +
          "L10.3857 4.38637C10.3455 4.48864 10.2788 4.57838 10.1924 4.64638" +
          "C10.0941 4.72512 9.97165 4.7675 9.84572 4.76638C9.73038 4.75974 9.61838 4.72542 9.51905 4.66636" +
          "C9.42005 4.59233 9.34565 4.49012 9.30571 4.37307L9.16571 3.9597" +
          "C9.14105 3.878 9.09505 3.80439 9.03238 3.7464C8.97365 3.68472 8.90025 3.63886 8.81905 3.61306" +
          "L8.40572 3.47972C8.29578 3.43683 8.19912 3.36552 8.12572 3.27305" +
          "C8.05578 3.17352 8.01852 3.0547 8.01905 2.93304C8.02292 2.8111 8.06231 2.69292 8.13238 2.59304" +
          "C8.20365 2.49988 8.30118 2.43023 8.41238 2.39304L8.81905 2.2597" +
          "C8.90112 2.2315 8.97612 2.18602 9.03905 2.12636C9.09825 2.06304 9.14365 1.98816 9.17238 1.90639" +
          "L9.31238 1.49306C9.35165 1.39012 9.41578 1.29848 9.49905 1.22638" +
          "C9.59471 1.15579 9.70752 1.11205 9.82572 1.09971C9.95158 1.09899 10.0746 1.13618 10.179 1.2064" +
          "C10.273 1.2771 10.3466 1.37138 10.3924 1.47972L10.5324 1.90639" +
          "C10.5612 1.98816 10.6066 2.06304 10.6657 2.12636C10.7277 2.18394 10.8001 2.2292 10.879 2.2597" +
          "L11.299 2.39972C11.4058 2.44174 11.5 2.51062 11.5724 2.59971" +
          "C11.6451 2.69824 11.6848 2.81726 11.6857 2.93972Z"
        }
      />
    </svg>
  )
}

function PlanProgress({
  value,
  max,
  label,
  detail,
}: {
  value: number
  max: number
  label: string
  detail: string
}) {
  return (
    <Progress
      value={Math.min(value, max)}
      max={max}
      aria-label={label}
      getAriaValueText={() => detail}
      className="w-full **:data-[slot=progress-track]:h-2.5 **:data-[slot=progress-track]:rounded-full
                 **:data-[slot=progress-track]:bg-background **:data-[slot=progress-indicator]:rounded-full
                 **:data-[slot=progress-indicator]:transition-none
                 **:data-[slot=progress-indicator]:bg-[linear-gradient(to_right,var(--primary)_42%,var(--background)_42%_43%,color-mix(in_oklab,var(--primary)_66%,var(--background))_43%_84%,var(--background)_84%_85%,color-mix(in_oklab,var(--primary)_35%,var(--background))_85%)]"
    />
  )
}
