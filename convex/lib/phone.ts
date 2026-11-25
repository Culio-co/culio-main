import { isSupportedCountry, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";

// Spec §2.4: phones are stored E.164, normalised with the business country as the default
// region. Same approach as `businessPhone` in ./regionalPricing.ts, generalised to any country.

export type NormalizedPhone = { phone: string; country?: string };

const allowed = /^[+\d\s().\-/]+$/;

/**
 * Normalises user or provider input to E.164. Accepts national numbers for `defaultCountry`,
 * international numbers with `+` or `00`, and international numbers missing the `+`
 * (as WhatsApp and many CSV exports send them). Returns null when the number is not valid.
 */
export function normalizePhone(input: string, defaultCountry?: string): NormalizedPhone | null {
  let value = input.trim().replace(/^00/, "+");
  if (!value || value.length > 40 || !allowed.test(value)) return null;
  if ((value.match(/\+/g) ?? []).length > 1 || (value.includes("+") && !value.startsWith("+"))) return null;
  const region = defaultCountry && isSupportedCountry(defaultCountry) ? (defaultCountry as CountryCode) : undefined;
  const candidates: string[] = [value];
  if (!value.startsWith("+")) {
    const digits = value.replace(/\D/g, "");
    // An international number typed without its "+" (e.g. "233241234567").
    if (digits.length >= 8) candidates.push("+" + digits);
  }
  for (const candidate of candidates) {
    if (!candidate.startsWith("+") && !region) continue;
    const parsed = parsePhoneNumberFromString(candidate, region);
    if (parsed?.isValid()) {
      value = parsed.number;
      return parsed.country ? { phone: value, country: parsed.country } : { phone: value };
    }
  }
  return null;
}

/** True when `phone` is already a valid E.164 number (what the database stores). */
export function isE164(phone: string): boolean {
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) return false;
  return parsePhoneNumberFromString(phone)?.isValid() ?? false;
}

/** Masks all but the last 4 digits, for logs and low-privilege displays. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "•".repeat(digits.length);
  return (phone.startsWith("+") ? "+" : "") + "•".repeat(digits.length - 4) + digits.slice(-4);
}
