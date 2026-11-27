import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import { nextSendWindowStart } from "../lib/time";

export async function getSettings(
  ctx: QueryCtx | MutationCtx,
  businessId: Id<"businesses">,
): Promise<Doc<"businessSettings">> {
  const row = await ctx.db
    .query("businessSettings")
    .withIndex("by_business", (q) => q.eq("businessId", businessId))
    .unique();
  if (row) return row;
  if (!("insert" in ctx.db)) fail("NOT_FOUND", "Workspace settings have not been initialized.");
  const id = await ctx.db.insert("businessSettings", {
    businessId,
    messaging: {
      sendWindowStart: "08:00",
      sendWindowEnd: "20:00",
      quietHoursEnabled: true,
      timezoneMode: "business",
      defaultOptOutText: "Reply STOP to opt out.",
      language: "en",
      followUpSlaMinutes: 60,
      autoAssign: { mode: "none", cursor: 0, memberUserIds: [] },
      requireCampaignApproval: false,
      pauseAutomationOnAgentReply: true,
    },
    consent: {
      optOutKeywords: ["STOP", "UNSUBSCRIBE", "NO", "CANCEL"],
      consentSources: ["manual", "import", "qr", "website"],
      marketingRequiresExplicitConsent: true,
      doubleOptIn: false,
      importRequiresConsent: true,
    },
    updatedAt: Date.now(),
  });
  return (await ctx.db.get(id))!;
}
export function listActiveMembers(ctx: QueryCtx, businessId: Id<"businesses">) {
  return ctx.db
    .query("businessMembers")
    .withIndex("by_business", (q) => q.eq("businessId", businessId).eq("status", "active"))
    .collect();
}
export function nextSendWindow(settings: Doc<"businessSettings">, timezone: string, from: number) {
  const { quietHoursEnabled, sendWindowStart: start, sendWindowEnd: end } = settings.messaging;
  return quietHoursEnabled ? nextSendWindowStart(from, { start, end }, timezone) : from;
}
export async function userWorkspaces(ctx: QueryCtx, userId: string) {
  const memberships = await ctx.db
    .query("businessMembers")
    .withIndex("by_user", (q) => q.eq("userId", userId).eq("status", "active"))
    .collect();
  const rows = await Promise.all(memberships.map((m) => ctx.db.get(m.businessId)));
  const businesses = rows.flatMap((b) => (b ? [{ _id: b._id, name: b.name }] : []));
  const state = await ctx.db
    .query("userState")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
  const activeId = businesses.find((b) => b._id === state?.activeBusinessId)?._id ?? businesses[0]?._id;
  return { businesses, activeId, state };
}
