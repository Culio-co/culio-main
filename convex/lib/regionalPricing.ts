import { isSupportedCountry, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import type { CoreBillingPeriod } from "./billing";

export const corePrices = {
    GHS: { monthlyPrice: 299, annualMonthlyPrice: 239, annualTotal: 2868 },
    USD: { monthlyPrice: 49, annualMonthlyPrice: 39, annualTotal: 468 },
} as const;

export function coreTermTotal(prices: { monthlyPrice: number; annualTotal: number }, period: CoreBillingPeriod) {
    switch (period) {
        case "monthly": return prices.monthlyPrice;
        case "annual": return prices.annualTotal;
        case "five-year": return prices.monthlyPrice * 60 * 0.5;
    }
}

export function businessPhone(phone: string, country: string) {
    let input = phone.trim().replace(/^00/, "+");
    if (!isSupportedCountry(country) || !/^[+\d\s().-]+$/.test(input)) return null;
    const digits = input.replace(/\D/g, "");
    if (country === "GH" && !input.startsWith("+") && digits.startsWith("233") && digits.length === 12) input = "+" + digits;
    const parsed = parsePhoneNumberFromString(input, country as CountryCode);
    return parsed?.isValid() && parsed.country ? parsed : null;
}

export function regionalPricing(country?: string, phone?: string) {
    const parsed = country && phone ? businessPhone(phone, country) : null;
    const confirmed = !!country && !!parsed;
    const mismatch = confirmed && (country === "GH") !== (parsed.country === "GH");
    const region: "ghana" | "global" | "unconfirmed" = !confirmed || mismatch ? "unconfirmed" : country === "GH" ? "ghana" : "global";
    const ghana = region === "ghana";
    return {
        region, currency: ghana ? "GHS" as const : "USD" as const,
        ...corePrices[ghana ? "GHS" : "USD"],
        issue: mismatch ? "Your country and phone number point to different pricing regions. Please confirm them in onboarding." : !confirmed ? "Add your country and a valid business phone number in onboarding to confirm your pricing." : null,
        phoneCountry: parsed?.country ?? null,
    };
}

export type RegionalPricing = ReturnType<typeof regionalPricing>;
