import { isSupportedCountry, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";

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
        monthlyPrice: ghana ? 299 : 49,
        annualMonthlyPrice: ghana ? 239 : 39,
        annualTotal: ghana ? 2868 : 468,
        issue: mismatch ? "Your country and phone number point to different pricing regions. Please confirm them in onboarding." : !confirmed ? "Add your country and a valid business phone number in onboarding to confirm your pricing." : null,
        phoneCountry: parsed?.country ?? null,
    };
}

export type RegionalPricing = ReturnType<typeof regionalPricing>;
