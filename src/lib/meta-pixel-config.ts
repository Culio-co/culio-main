export const META_PIXEL_ID = "1705748157823486"

export const CONSENT_COOKIE_NAME = "c15t"

export function hasSavedMarketingConsent(value: string | undefined) {
  // c15t's v2 cookie records granted categories as comma-separated key/value pairs.
  return value?.split(",").includes("c.marketing:1") ?? false
}
