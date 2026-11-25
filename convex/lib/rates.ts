// Cost table for estimates (spec §5.6 `estimateCost`, open decision D5).
//
// PLACEHOLDER figures: approximate WhatsApp Business per-message prices in USD, by the
// recipient's country. Verify against Meta's current rate card before launch and update
// here; nothing else hard-codes a price. Rates are kept in micro-dollars so per-message
// prices below one cent stay exact; totals are returned in integer minor units (cents).

export const RATE_CURRENCY = "USD";
const MICROS_PER_MINOR = 10_000; // 1 cent = 10,000 micro-dollars

export type WhatsappCategory = "marketing" | "utility" | "service";

type CountryRates = { marketing: number; utility: number };

const WHATSAPP_RATES_MICROS: Record<string, CountryRates> = {
  GH: { marketing: 22_500, utility: 4_000 },
  NG: { marketing: 51_600, utility: 6_700 },
  KE: { marketing: 22_500, utility: 4_000 },
  ZA: { marketing: 37_900, utility: 7_600 },
  US: { marketing: 25_000, utility: 4_000 },
  CA: { marketing: 25_000, utility: 4_000 },
  GB: { marketing: 52_900, utility: 22_000 },
  IN: { marketing: 10_700, utility: 1_400 },
};
const DEFAULT_WHATSAPP_RATES: CountryRates = { marketing: 60_400, utility: 7_700 };

/** Price of one WhatsApp message in micro-dollars. Service replies inside the 24-hour window are free. */
export function whatsappRateMicros(country: string | undefined, category: WhatsappCategory): number {
  if (category === "service") return 0;
  const rates = (country && WHATSAPP_RATES_MICROS[country.toUpperCase()]) || DEFAULT_WHATSAPP_RATES;
  return rates[category];
}

/** Estimated WhatsApp cost in USD minor units for `count` messages (rounded up). */
export function whatsappCostMinor(country: string | undefined, category: WhatsappCategory, count: number): number {
  if (count <= 0) return 0;
  return Math.ceil((whatsappRateMicros(country, category) * count) / MICROS_PER_MINOR);
}

/** SMS credits per segment by destination country. PLACEHOLDER: 1 local, 2 international. */
export function smsCreditsPerSegment(destinationCountry: string | undefined, businessCountry: string | undefined): number {
  if (!destinationCountry || !businessCountry) return 1;
  return destinationCountry.toUpperCase() === businessCountry.toUpperCase() ? 1 : 2;
}

/** SMS credits for a message of `segments` segments. */
export function smsCredits(segments: number, destinationCountry?: string, businessCountry?: string): number {
  if (segments <= 0) return 0;
  return segments * smsCreditsPerSegment(destinationCountry, businessCountry);
}
