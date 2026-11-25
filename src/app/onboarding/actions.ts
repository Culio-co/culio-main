"use server"

import { ConvexError } from "convex/values"
import { fetchAuthMutation, isAuthenticated } from "@/lib/auth-server"
import { api } from "../../../convex/_generated/api"

type BusinessInput = { businessName: string; branches: number; country: string; city: string }
type SaveResult = { ok: true } | { ok: false; error: string; sessionExpired?: boolean }

const sessionExpired = (): SaveResult => ({ ok: false, sessionExpired: true, error: "Your session has expired. Please sign in again to save your details." })

export async function saveBusinessSocials(socials: Record<string, string>): Promise<SaveResult> {
    try {
        if (!(await isAuthenticated())) return sessionExpired()
        await fetchAuthMutation(api.onboarding.saveSocials, { socials })
        return { ok: true }
    } catch (error) {
        return { ok: false, error: error instanceof ConvexError && typeof error.data === "string" ? error.data : "Unable to save your social profiles. Please try again." }
    }
}
export async function saveBusinessContact(phone: string, profile?: { industry: string; subcategory: string; website: string; timezone: string }): Promise<SaveResult> {
    try {
        if (!(await isAuthenticated())) return sessionExpired()
        await fetchAuthMutation(api.onboarding.saveContact, { phone, ...profile })
        return { ok: true }
    } catch (error) {
        return { ok: false, error: error instanceof ConvexError && typeof error.data === "string" ? error.data : "We couldn’t save your phone number. Please try again." }
    }
}

export async function saveBusinessDetails(input: BusinessInput): Promise<SaveResult> {
    try {
        if (!(await isAuthenticated())) return sessionExpired()
        // Use the request's session, as the protected onboarding page does.
        // Never rely on the browser's Convex connection being authenticated yet.
        await fetchAuthMutation(api.onboarding.saveBusiness, input)
        return { ok: true }
    } catch (error) {
        if (error instanceof ConvexError) {
            if (error.data === "Unauthenticated") return sessionExpired()
            if (typeof error.data === "string") return { ok: false, error: error.data }
        }
        return { ok: false, error: "We couldn’t save your details. Please try again." }
    }
}
