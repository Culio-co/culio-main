"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { useConvexAuth, useMutation } from "convex/react"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { EmptyState, PageBody, useRunAction, useWorkspace } from "@/components/dashboard/kit"
import { Skeleton } from "@/components/ui/skeleton"
import { LinkButton } from "@/components/dashboard/messaging/form"
import { GOALS, type Goal } from "./labels"

/** `/dashboard/campaigns/new?goal=&segmentId=&templateId=&contactIds=`: creates a draft and continues in the builder (§5.11, §7.5). */
export function CampaignNew() {
    const router = useRouter()
    const search = useSearchParams()
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const { isAuthenticated } = useConvexAuth()
    const create = useMutation(api.campaigns.mutations.create)
    const createForContacts = useMutation(api.campaigns.mutations.createDraftForContacts)
    const started = useRef(false)
    const [failed, setFailed] = useState(false)
    const allowed = can("campaigns.manage")

    useEffect(() => {
        if (started.current || !allowed || !isAuthenticated) return
        started.current = true
        const goalParam = search.get("goal") as Goal | null
        const goal = GOALS.some(item => item.value === goalParam) ? goalParam! : "promo"
        const contactIds = (search.get("contactIds") ?? "").split(",").filter(Boolean).slice(0, 50) as Id<"contacts">[]
        const segmentId = (search.get("segmentId") || undefined) as Id<"segments"> | undefined
        const templateId = (search.get("templateId") || undefined) as Id<"templates"> | undefined
        void run(() => contactIds.length ? createForContacts({ businessId, contactIds, goal }) : create({ businessId, goal, segmentId, templateId }))
            .then(id => id ? router.replace(`/dashboard/campaigns/${id}/edit`) : setFailed(true))
    }, [allowed, isAuthenticated, businessId, create, createForContacts, router, run, search])

    if (!allowed) return <PageBody><EmptyState title="You can't create campaigns" body="Ask an owner, admin or marketer to create this campaign." actions={<LinkButton variant="outline" href="/dashboard/campaigns">Back to campaigns</LinkButton>} /></PageBody>
    if (failed) return <PageBody><EmptyState title="The campaign couldn't be created" body="Please try again." actions={<LinkButton variant="outline" href="/dashboard/campaigns">Back to campaigns</LinkButton>} /></PageBody>
    return <PageBody><p className="sr-only" role="status">Creating your campaign…</p><Skeleton className="h-96" /></PageBody>
}
