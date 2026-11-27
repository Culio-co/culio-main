import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { bumpEntityStat, readEntityStats, recordEvent } from "../core/events";
import { fail } from "../lib/errors";
import { captureCode, refToken } from "../lib/ids";
import { isDemoProvider } from "../messaging/providers";
import { consumeRateLimit } from "../integrations/lib";

// Spec §7.9 capture links: QR codes, WhatsApp/SMS links, website widget, Instagram and Google
// Business links. A link's `code` is its URL slug (/l/<code>); its `refToken` marks the opening
// message so the inbound pipeline can attribute the lead (messaging/inbound.ts).

export const CAPTURE_KINDS = ["qr", "whatsapp_link", "website_widget", "instagram", "google_business", "ad"] as const;
export type CaptureKind = (typeof CAPTURE_KINDS)[number];
export const OPENING_MESSAGE_LIMIT = 300;
export const SCANS_RECORDED_PER_MINUTE = 60;

/** Use-case presets for the QR generator (§7.9). */
export const CAPTURE_PRESETS = [
  { key: "store_counter", label: "Store counter", openingMessage: "Hi! I'm at your store and would like some help." },
  { key: "menu", label: "Menu or service list", openingMessage: "Hi! I'd like to see your menu and prices." },
  { key: "flyer", label: "Flyers", openingMessage: "Hi! I saw your flyer and I'd like to know more." },
  { key: "instagram_bio", label: "Instagram bio", openingMessage: "Hi! I found you on Instagram." },
  { key: "event_booth", label: "Event booth", openingMessage: "Hi! We met at your booth today." },
  { key: "real_estate_sign", label: "Real estate sign", openingMessage: "Hi! I'm interested in the property on your sign." },
] as const;

/** Unique slug (global, `by_code`) and ref marker (per business, `by_business_ref`). */
export async function newLinkIdentifiers(ctx: MutationCtx, businessId: Id<"businesses">): Promise<{ code: string; refToken: string }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = captureCode();
    const token = refToken();
    const codeTaken = await ctx.db.query("captureLinks").withIndex("by_code", q => q.eq("code", code)).first();
    const refTaken = await ctx.db.query("captureLinks").withIndex("by_business_ref", q => q.eq("businessId", businessId).eq("refToken", token)).first();
    if (!codeTaken && !refTaken) return { code, refToken: token };
  }
  fail("CONFLICT", "Couldn't create a unique link. Please try again.");
}

/** Public URL of a capture link, or null when SITE_URL is not configured. */
export function linkUrl(code: string, siteUrl = process.env.SITE_URL): string | null {
  if (!siteUrl) return null;
  try {
    return new URL(`/l/${code}`, siteUrl).href;
  } catch {
    return null;
  }
}

/** The prefilled text the customer sends: the opening message plus the ref marker. */
export function prefilledText(link: Pick<Doc<"captureLinks">, "openingMessage" | "refToken">): string {
  return `${link.openingMessage.trim()} (ref ${link.refToken})`;
}

/**
 * Where /l/<code> redirects: `https://wa.me/<number>?text=…` or `sms:<number>?&body=…`.
 * Null for demo channels (no real number; the dashboard shows the scan preview and
 * "Simulate customer message" instead) and for channels without a number.
 */
export function redirectTarget(link: Pick<Doc<"captureLinks">, "openingMessage" | "refToken" | "destination">, channel: Pick<Doc<"channels">, "provider" | "phoneNumber">): string | null {
  if (isDemoProvider(channel.provider) || !channel.phoneNumber) return null;
  const digits = channel.phoneNumber.replace(/\D/g, "");
  if (!digits) return null;
  const text = encodeURIComponent(prefilledText(link));
  return link.destination === "whatsapp" ? `https://wa.me/${digits}?text=${text}` : `sms:+${digits}?&body=${text}`;
}

export type LinkStats = { scans: number; messages: number; leads: number; conversions: number };

export async function linkStats(ctx: QueryCtx | MutationCtx, linkId: Id<"captureLinks">): Promise<LinkStats> {
  const stats = await readEntityStats(ctx, "captureLink", linkId);
  return { scans: stats.scans ?? 0, messages: stats.messages ?? 0, leads: stats.leads ?? 0, conversions: stats.conversions ?? 0 };
}

/**
 * A visit to /l/<code>: records `capture.scanned` (no cookies, no PII) and returns where to send
 * the visitor. Unknown or archived codes return null (the route answers 404 without detail).
 * Called by the /l/[code] route once it is approved (held back; see sync-a.md).
 */
export async function recordScan(ctx: MutationCtx, code: string): Promise<{ target: string | null; demo: boolean; prefilledText: string } | null> {
  if (!/^[a-z0-9]{4,16}$/.test(code)) return null;
  const link = await ctx.db.query("captureLinks").withIndex("by_code", q => q.eq("code", code)).first();
  if (!link || link.archivedAt !== undefined) return null;
  const channel = await ctx.db.get(link.channelId);
  if (!channel) return null;
  // A4.4: customers are never blocked, but at most SCANS_RECORDED_PER_MINUTE opens per link are
  // counted, so scripted requests can't inflate stats or fill the events table.
  if ((await consumeRateLimit(ctx, `scan:${link._id}`, SCANS_RECORDED_PER_MINUTE)) === null) {
    await bumpEntityStat(ctx, { businessId: link.businessId, entityType: "captureLink", entityId: link._id, counts: { scans: 1 } });
    await recordEvent(ctx, {
      businessId: link.businessId, type: "capture.scanned", summary: `Someone opened "${link.name}".`,
      captureLinkId: link._id, channel: link.destination, source: link.kind, metadata: { kind: link.kind },
    });
  }
  return { target: redirectTarget(link, channel), demo: isDemoProvider(channel.provider), prefilledText: prefilledText(link) };
}
