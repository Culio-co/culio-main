import { corePrices } from "../../convex/lib/regionalPricing"

export const CHRISTMAS_DISCOUNT_PERCENT = 50

export const corePlanPrices = {
    ...corePrices,
    EUR: { monthlyPrice: 45, annualMonthlyPrice: 35, annualTotal: 420 },
    GBP: { monthlyPrice: 39, annualMonthlyPrice: 31, annualTotal: 372 },
} as const

export const displayCurrencies = {
    GHS: {
        flagSrc: "/assets/flags/GH.svg",
        name: "Ghanaian cedi",
        symbol: "GH₵",
    },
    USD: {
        flagSrc: "/assets/flags/US.svg",
        name: "US dollar",
        symbol: "$",
    },
    EUR: {
        flagSrc: "/assets/flags/EU.svg",
        name: "Euro",
        symbol: "€",
    },
    GBP: {
        flagSrc: "/assets/flags/GB.svg",
        name: "British pound",
        symbol: "£",
    },
} as const

export type DisplayCurrency = keyof typeof displayCurrencies
export const currencyCodes = Object.keys(displayCurrencies) as DisplayCurrency[]

// EUR is the display currency across Europe, including countries outside the eurozone.
const europeanCountries = new Set([
    "AD", "AL", "AT", "AX", "BA", "BE", "BG", "BY", "CH", "CY", "CZ", "DE",
    "DK", "EE", "ES", "FI", "FO", "FR", "GI", "GR", "HR", "HU", "IE", "IS",
    "IT", "LI", "LT", "LU", "LV", "MC", "MD", "ME", "MK", "MT", "NL", "NO",
    "PL", "PT", "RO", "RS", "RU", "SE", "SI", "SJ", "SK", "SM", "TR", "UA",
    "VA", "XK",
])
const sterlingCountries = new Set(["GB", "UK", "GG", "IM", "JE"])

export function displayCurrencyForCountry(country?: string | null): DisplayCurrency {
    const code = country?.trim().toUpperCase() ?? ""
    if (code === "GH") return "GHS"
    if (sterlingCountries.has(code)) return "GBP"
    return europeanCountries.has(code) ? "EUR" : "USD"
}

export function formatPrice(amount: number, currency: DisplayCurrency) {
    const cents = Math.round(amount * 100)
    const formattedAmount = (cents / 100).toLocaleString("en-US", {
        minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    })

    return displayCurrencies[currency].symbol + formattedAmount
}
