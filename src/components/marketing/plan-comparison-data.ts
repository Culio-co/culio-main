import type { ActivationPlan } from "@/components/onboarding/activation-plans"

import { catalog, type Feature, type LimitKey, type PlanKey } from "../../../convex/lib/plans"

/** `true` draws a check, `false` a dash, and a string is shown as written. */
export type ComparisonValue = boolean | string

export type ComparisonRow = { label: string; values: ComparisonValue[] }
export type ComparisonGroup = { title: string; rows: ComparisonRow[] }

/** The catalog plan each public plan grants (see `convex/plans/lib.ts`). */
const catalogPlans: Record<ActivationPlan["id"], PlanKey> = {
    trial: "trial",
    core: "growth",
    enterprise: "business",
}

const planOrder: ActivationPlan["id"][] = ["trial", "core", "enterprise"]
const catalogs = planOrder.map(id => catalog(catalogPlans[id]))

function limit(key: LimitKey): string[] {
    return catalogs.map(({ limits }) => limits[key]?.toLocaleString("en-US") ?? "Unlimited")
}

function feature(key: Feature): boolean[] {
    return catalogs.map(({ features }) => features[key])
}

/** Same order as `planOrder`: trial, Core, Enterprise. Copy for trial-only demos matches the plan cards. */
export const comparisonGroups: ComparisonGroup[] = [
    {
        title: "Usage",
        rows: [
            { label: "Contacts", values: limit("contacts") },
            { label: "Team seats", values: limit("seats") },
            { label: "Active automations", values: limit("activeAutomations") },
            { label: "Locations", values: limit("branches") },
        ],
    },
    {
        title: "Channels and capture",
        rows: [
            { label: "WhatsApp Business and SMS", values: feature("live_channels").map((on, i) => (i === 0 ? "Demo inbox" : on)) },
            { label: "QR codes, website widget and bio links", values: feature("qr_capture").map((on, i) => (i === 0 ? "Demo links" : on)) },
            { label: "Review and referral flows", values: feature("review_referral_flows") },
        ],
    },
    {
        title: "Campaigns and automation",
        rows: [
            { label: "Campaigns", values: feature("campaign_builder").map((on, i) => (i === 0 ? "Drafts only" : on)) },
            { label: "Saved replies", values: feature("saved_replies") },
            { label: "Audience segments", values: feature("segment_builder") },
            { label: "Automations", values: feature("automations") },
            { label: "Advanced automations", values: feature("advanced_automations") },
        ],
    },
    {
        title: "Insights",
        rows: [
            { label: "Conversation analytics", values: feature("standard_analytics") },
            { label: "Advanced reporting", values: feature("advanced_analytics") },
            { label: "Response time tracking", values: feature("sla_tools") },
        ],
    },
    {
        title: "Team and admin",
        rows: [
            { label: "Branch routing", values: feature("multi_branch") },
            { label: "Custom roles and permissions", values: feature("role_permissions") },
            { label: "Custom contact fields", values: feature("custom_fields") },
            { label: "Integrations", values: feature("integrations") },
            { label: "API access and webhooks", values: feature("api_webhooks") },
        ],
    },
]
