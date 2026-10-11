import { parsePhoneNumberFromString } from "libphonenumber-js"

type LeadAlert = {
    firstName: string
    lastName: string
    company: string
    category: string
    phone: string
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" })

const COUNTRIES_WITH_THE = new Set([
    "United States",
    "United Kingdom",
    "United Arab Emirates",
    "Netherlands",
    "Philippines",
    "Czech Republic",
    "Bahamas",
    "Gambia",
])

function countryFromPhone(phone: string) {
    const region = parsePhoneNumberFromString(phone)?.country
    if (!region) return "an unknown country"
    const name = regionNames.of(region) ?? "an unknown country"
    return COUNTRIES_WITH_THE.has(name) ? `the ${name}` : name
}

export function formatLeadAlert(lead: LeadAlert) {
    const name = `${lead.firstName} ${lead.lastName}`
    const category = lead.category || "unspecified"
    const article = lead.category ? "a" : "an"
    const country = countryFromPhone(lead.phone)

    return `New lead interested in Culio, ${name} who runs ${lead.company}, ${article} ${category} business in ${country}, contact them at ${lead.phone} to qualify and demo Culio to them`
}

async function sendToChat(token: string, chatId: string, text: string) {
    try {
        const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, text }),
        })

        if (!response.ok) {
            const result = (await response.json().catch(() => null)) as { description?: string } | null
            console.error(`Telegram lead alert was not sent to ${chatId}:`, result?.description ?? response.status)
        }
    } catch (error) {
        console.error(`Telegram lead alert request to ${chatId} failed:`, error instanceof Error ? error.message : "unknown")
    }
}

export async function sendLeadAlert(lead: LeadAlert) {
    const token = process.env.TELEGRAM_BOT_TOKEN
    const chatIds = (process.env.TELEGRAM_CHAT_ID ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    if (!token || !chatIds.length) {
        console.error("TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not set")
        return
    }

    const text = formatLeadAlert(lead)
    await Promise.all(chatIds.map((chatId) => sendToChat(token, chatId, text)))
}
