export type CaptureKind = "qr" | "whatsapp_link" | "website_widget" | "instagram" | "google_business" | "ad"

export const CAPTURE_KIND_LABELS: Record<CaptureKind, string> = {
    qr: "QR code", whatsapp_link: "Chat link", website_widget: "Website widget", instagram: "Instagram link", google_business: "Google Business link", ad: "Ad link",
}

/** §7.9 use-case presets (mirrors convex/capture/lib CAPTURE_PRESETS). */
export const CAPTURE_PRESETS = [
    { key: "store_counter", label: "Store counter", openingMessage: "Hi! I'm at your store and would like some help." },
    { key: "menu", label: "Menu or service list", openingMessage: "Hi! I'd like to see your menu and prices." },
    { key: "flyer", label: "Flyers", openingMessage: "Hi! I saw your flyer and I'd like to know more." },
    { key: "instagram_bio", label: "Instagram bio", openingMessage: "Hi! I found you on Instagram." },
    { key: "event_booth", label: "Event booth", openingMessage: "Hi! We met at your booth today." },
    { key: "real_estate_sign", label: "Real estate sign", openingMessage: "Hi! I'm interested in the property on your sign." },
] as const
