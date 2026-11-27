import { corePrices } from "../../convex/lib/regionalPricing"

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

export function formatPrice(amount: number, currency: DisplayCurrency) {
    const cents = Math.round(amount * 100)
    const formattedAmount = (cents / 100).toLocaleString("en-US", {
        minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    })

    return displayCurrencies[currency].symbol + formattedAmount
}
