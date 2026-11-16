"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { IconLayoutDashboard, IconMessage, IconBook, IconAdjustments, IconPlug, IconLock, IconPlus, IconChevronRight, IconSparkles, IconMenu2 } from "@tabler/icons-react"
import ActivateAgentButton from "./activate-agent-button"
import { authClient } from "@/lib/auth-client"
import AgentChat from "./agent-chat"
import { useWorkspacePreview } from "./workspace-preview-store"
import { LocalBillingSwitch, ManageBillingButton, useBillingSummary } from "./billing-controls"
import type { BillingSummary } from "../../../convex/lib/billing"

const sections = [
    { id: "overview", title: "Overview", icon: IconLayoutDashboard },
    { id: "agent", title: "Your agent", icon: IconMessage },
    { id: "knowledge", title: "Knowledge", icon: IconBook },
    { id: "workflows", title: "Workflows", icon: IconAdjustments },
    { id: "channels", title: "Channels", icon: IconMessage },
    { id: "integrations", title: "Integrations", icon: IconPlug },
] as const
type Section = typeof sections[number]["id"]

const sectionActions = {
    agent: ["Create another agent"],
    channels: ["WhatsApp Business", "SMS", "Website chat"],
    integrations: ["Connect your calendar", "Connect your CRM", "Browse integrations"],
    knowledge: ["Add business knowledge", "Import your website", "Upload a document"],
    workflows: ["Create a workflow", "Configure a handoff", "Set up follow-ups"],
}

const actionCardClass = "flex items-center justify-between rounded-xl border border-[#e9e9e9] bg-white p-5 text-sm"

export default function DashboardPage({ userId, initialBilling, showBillingSwitch = false }: { userId: string; initialBilling: BillingSummary; showBillingSwitch?: boolean }) {
    const [billing, setBilling] = useBillingSummary(initialBilling)
    const data = useWorkspacePreview(userId)
    const router = useRouter()
    const [section, setSection] = useState<Section>("overview")
    const [menu, setMenu] = useState(false)
    const [loggingOut, setLoggingOut] = useState(false)
    const [error, setError] = useState("")
    const title = sections.find(item => item.id === section)?.title
    const agentName = data?.agent.name ?? "your agent"
    const billingEndLabel = billing.testAccess ? "Test access expires"
        : billing.prepaid ? "Access expires"
        : billing.cancelAtPeriodEnd ? "Access ends" : "Current period ends"
    async function logout() {
        setLoggingOut(true)
        try {
            const result = await authClient.signOut()
            if (result.error) throw new Error("Logout failed")
            router.replace("/auth/signin"); router.refresh()
        } catch { setError("Unable to log out. Please try again."); setLoggingOut(false) }
    }
    return <main className="flex h-dvh flex-col overflow-hidden bg-[#fafafa] text-[#171717]">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#e9e9e9] bg-white px-5 sm:px-7"><div className="flex items-center gap-4"><button type="button" aria-label="Toggle dashboard navigation" aria-expanded={menu} onClick={() => setMenu(!menu)} className="md:hidden"><IconMenu2 size={20} /></button><Link href="/dashboard" className="flex items-center gap-1"><Image src="/assets/culio-logo-icon.svg" width={26} height={26} alt="" /><span className="text-lg font-semibold tracking-tight">Culio</span></Link><span className="hidden border-l border-[#eee] pl-4 text-xs text-[#999] sm:block">{data?.business.name ?? "Your workspace"}</span></div><div className="flex items-center gap-4">{billing.canManageBilling && !billing.prepaid ? <ManageBillingButton /> : <Link href="/activate" className="text-xs text-[#ff7633]">{billing.prepaid ? "Renew access" : "Activate workspace"}</Link>}<button type="button" onClick={logout} disabled={loggingOut} className="cursor-pointer text-xs text-[#888] disabled:opacity-50">{loggingOut ? "Logging out…" : "Log out"}</button></div></header>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#eee] bg-white px-6 py-2 text-[11px] text-[#888]"><span role="status">Plan: {billing.hasAccess ? "Culio" : "Free"} · {billing.status === "inactive" ? "Not paid" : billing.status.replaceAll("_", " ")}</span>{billing.currentPeriodEnd && <span>{billingEndLabel} {new Date(billing.currentPeriodEnd).toLocaleDateString()}</span>}{showBillingSwitch && <LocalBillingSwitch billing={billing} onChange={setBilling} />}</div>
        {error && <p role="alert" className="bg-red-50 px-6 py-2 text-xs text-red-600">{error}</p>}
        <div className="relative flex min-h-0 flex-1">
            <aside aria-label="Dashboard navigation" className={`${menu ? "absolute inset-y-0 left-0 z-20 flex shadow-xl" : "hidden"} w-[230px] shrink-0 flex-col border-r border-[#e9e9e9] bg-white p-5 md:static md:flex md:shadow-none`}>
                <p className="mb-4 text-[10px] uppercase tracking-wide text-[#aaa]">Workspace</p><nav className="space-y-1">{sections.map(({ id, title: label, icon: Icon }) => <button type="button" key={id} aria-current={section === id ? "page" : undefined} onClick={() => { setSection(id); setMenu(false) }} className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs ${section === id ? "bg-[#fff0e6] text-[#df6425]" : "text-[#888] hover:bg-[#f6f6f6]"}`}><Icon size={16} />{label}</button>)}</nav>
                {billing.hasAccess ? (
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-1 rounded-lg border border-[#e9e9e9] px-3 py-2.5 text-xs text-[#888]">
                        <span className="flex items-center gap-2"><IconPlus size={14} />Create another agent</span>
                        <span className="text-[10px]">Coming soon</span>
                    </div>
                ) : (
                    <Link href="/activate" className="mt-6 flex items-center justify-between rounded-lg border border-[#e9e9e9] px-3 py-2.5 text-xs"><span className="flex items-center gap-2"><IconPlus size={14} />Create another agent</span><IconLock size={13} /></Link>
                )}
                <div className="mt-auto rounded-xl bg-[#fafafa] p-3 text-[11px] leading-relaxed text-[#999]">Manage your agents, channels, and business knowledge.</div>
            </aside>
            <section aria-label="Dashboard content" className="flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="shrink-0 border-b border-[#eee] bg-white px-6 py-5 sm:px-9"><h1 className="text-lg font-medium tracking-tight">{section === "agent" && data ? data.agent.name : title}</h1><p className="mt-1 text-[11px] text-[#999]">{section === "agent" ? "Chat with your agent" : "Your business workspace"}</p></header>
                {section === "agent" && data ? (
                    <AgentChat userId={userId} agent={data.agent} business={data.business} hasPaidAccess={billing.hasAccess} />
                ) : (
                    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-7 sm:px-9">
                        {section === "overview" ? (
                            <div className="max-w-4xl">
                                <h2 className="text-2xl font-medium tracking-tight">Welcome to {data?.business.name ?? "your workspace"}</h2>
                                <p className="mt-2 text-sm text-[#999]">Manage your agent and prepare it for customer conversations.</p>
                                <div className="mt-7 grid gap-4 sm:grid-cols-3">
                                    {[["Your agents", data ? "1" : "0"], ["Connected channels", "0"], ["Status", "Not live"]].map(([label, value]) => (
                                        <div key={label} className="rounded-xl border border-[#e9e9e9] bg-white p-5">
                                            <p className="text-xs text-[#999]">{label}</p>
                                            <p className="mt-3 text-2xl font-medium">{value}</p>
                                        </div>
                                    ))}
                                </div>
                                {data ? (
                                    <button type="button" onClick={() => setSection("agent")} className="mt-6 flex w-full cursor-pointer items-center gap-4 rounded-xl border border-[#e9e9e9] bg-white p-5 text-left">
                                        <IconSparkles size={23} className="text-[#ff7633]" />
                                        <span className="flex-1">
                                            <span className="block text-sm font-medium">{data.agent.name}</span>
                                            <span className="mt-1 block text-xs text-[#999]">Your agent · Open conversation</span>
                                        </span>
                                        <IconChevronRight size={17} />
                                    </button>
                                ) : (
                                    <Link href="/onboarding?step=4" className="mt-6 block text-sm text-[#ff7633]">Return to onboarding to create your agent →</Link>
                                )}
                                <ActivateAgentButton agentName={agentName} hasPaidAccess={billing.hasAccess} className="mt-6 h-10 rounded-lg! text-xs" />
                            </div>
                        ) : (
                            <div className="max-w-3xl">
                                <h2 className="text-xl font-medium">{title}</h2>
                                {!billing.hasAccess && <p className="mt-2 text-sm text-[#999]">Activate your workspace to use {title?.toLowerCase()}.</p>}
                                <div className="mt-6 space-y-3">
                                    {sectionActions[section].map(item => {
                                        if (!billing.hasAccess) {
                                            return <Link key={item} href="/activate" className={`${actionCardClass} transition-colors hover:border-[#ffc8a9]`}><span>{item}</span><IconLock size={15} className="text-[#aaa]" /></Link>
                                        }
                                        if (item === "WhatsApp Business") {
                                            return <ActivateAgentButton key={item} agentName={agentName} hasPaidAccess={billing.hasAccess} label={item} variant="secondary" className="h-auto w-full justify-start rounded-xl border-[#e9e9e9] bg-white p-5 text-sm text-[#171717] hover:border-[#ffc8a9] hover:bg-white" />
                                        }
                                        return <div key={item} className={`${actionCardClass} gap-3 text-[#888]`}><span>{item}</span><span className="shrink-0 text-xs">Coming soon</span></div>
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </section>
        </div>
    </main>
}
