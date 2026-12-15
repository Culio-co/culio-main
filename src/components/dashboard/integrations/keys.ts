// A plain module, not "use client": the server route reads this list to 404 unknown keys, and a value imported from a
// client module reaches the server as a client reference rather than the array.
export const INTEGRATION_KEYS = ["website_form", "instagram", "google_business", "meta_ads", "csv_import", "zapier_webhook", "booking", "pos", "shopify", "calendar", "hubspot", "stripe"]
