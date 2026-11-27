import { getCountries, getCountryCallingCode } from "libphonenumber-js/min"

import { countryCodes } from "../../../convex/lib/countries"

export const regionNames = new Intl.DisplayNames(["en"], { type: "region" })

export const countries = countryCodes
    .map(code => ({ code, name: regionNames.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name))

export const phoneCountries = getCountries()
    .map(code => ({
        code,
        name: regionNames.of(code) ?? code,
        callingCode: getCountryCallingCode(code),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

export type PhoneCountry = (typeof phoneCountries)[number]

export const socialProfiles = [
    { name: "Instagram", prefix: "https://instagram.com/" },
    { name: "X", prefix: "https://x.com/" },
    { name: "Facebook", prefix: "https://facebook.com/" },
    { name: "TikTok", prefix: "https://tiktok.com/@" },
    { name: "LinkedIn", prefix: "https://linkedin.com/company/" },
]

const socialHandlePattern = /^(?!\.{1,2}$)[\p{L}\p{N}._-]+$/u

function parseSocialUrl(value: string) {
    if (!/^https?:/i.test(value.trimStart())) return null
    try {
        const url = new URL(value)
        return !url.username && !url.password ? url : null
    } catch {
        return null
    }
}

export function socialProfileField(prefix: string, value: string) {
    const url = parseSocialUrl(value)
    if (!url) return { prefix, value }

    const base = new URL(prefix)
    if (url.hostname.replace(/^www\./, "") === base.hostname && url.pathname.startsWith(base.pathname)) {
        const handle = url.pathname.slice(base.pathname.length).replace(/\/$/, "")
        if (socialHandlePattern.test(handle)) return { prefix, value: handle }
    }

    return { prefix: "", value }
}

export function socialProfileUrl(prefix: string, value: string) {
    const text = value.trim()
    if (!text || parseSocialUrl(text)) return text

    const handle = text.replace(/^@/, "")
    return socialHandlePattern.test(handle) ? prefix + encodeURIComponent(handle) : null
}
