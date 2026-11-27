"use server"

import { ConvexError } from "convex/values"
import { api } from "../../convex/_generated/api"
import type { CoreBillingPeriod } from "../../convex/lib/billing"
import { fetchAuthAction, fetchAuthMutation, fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"

export async function startCheckout(frequency: CoreBillingPeriod, paidTest = false, currency?: "USD" | "GHS") {
    try {
        if (!(await isAuthenticated())) return { error: "Please sign in again to subscribe." }
        if (!["monthly", "annual", "five-year"].includes(frequency)) return { error: "Choose a billing period." }
        return await fetchAuthAction(api.bachs.createCheckout, { frequency, paidTest, currency })
    } catch (error) {
        return { error: error instanceof ConvexError && typeof error.data === "string" ? error.data : "We couldn’t open checkout. Please try again." }
    }
}

export async function startFreeTestCheckout() {
    try {
        if (!(await isAuthenticated())) return { error: "Please sign in again to continue." }
        return await fetchAuthAction(api.bachs.createFreeTestCheckout, {})
    } catch (error) {
        return { error: error instanceof ConvexError && typeof error.data === "string" ? error.data : "We couldn’t open the free checkout. Please try again." }
    }
}

export async function manageBilling() {
    try {
        if (!(await isAuthenticated())) return { error: "Please sign in again to manage billing." }
        return { url: await fetchAuthAction(api.bachs.openPortal, {}) }
    } catch { return { error: "We couldn’t open billing settings. Please try again." } }
}

export async function readBilling() {
    if (!(await isAuthenticated())) return null
    return fetchAuthQuery(api.billing.getMine, {})
}

export async function readCheckoutConfirmation(reference: string) {
    if (!(await isAuthenticated())) return false
    return fetchAuthQuery(api.billing.checkoutConfirmation, { reference })
}

export async function setLocalBillingAccess(paid: boolean | null) {
    if (process.env.NODE_ENV !== "development" || !(await isAuthenticated())) return { error: "This control is unavailable." }
    try {
        await fetchAuthMutation(api.billing.setDevelopmentAccess, { paid })
        return { billing: await fetchAuthQuery(api.billing.getMine, {}) }
    } catch { return { error: "Unable to change access. Please try again." } }
}
