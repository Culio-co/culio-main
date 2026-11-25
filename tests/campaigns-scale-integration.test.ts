// Spec §7.5 acceptance: "a 5,000-recipient demo campaign completes without transaction-limit
// errors" and "list and detail counters match campaignRecipients counts exactly at completion".
// convex-test enforces Convex's per-transaction read/write/index-range limits.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { campaignStats } from "../convex/campaigns/lib";
import { readStats } from "../convex/core/events";
import { createUser, createWorkspace, setupConvex } from "./helpers/workspace";

const RECIPIENTS = 5_000;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-11-25T09:00:00Z") });
  vi.spyOn(Math, "random").mockReturnValue(0.99); // demo: every SMS delivered, no replies
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test(`a ${RECIPIENTS.toLocaleString("en")}-recipient demo SMS campaign completes with exact counters`, async () => {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  const { businessId } = await createWorkspace(t, owner);
  const now = Date.now();
  for (let batch = 0; batch < RECIPIENTS / 500; batch++) {
    await t.run(async ctx => {
      for (let index = 0; index < 500; index++) {
        const phone = `+23324${String(batch * 500 + index).padStart(7, "0")}`;
        await ctx.db.insert("contacts", {
          businessId, phone, phoneCountry: "GH", firstName: `Customer ${batch * 500 + index}`, searchText: phone, whatsapp: "unknown", sms: "yes",
          tagIds: [], lifecycleStage: "customer", ownerUserId: null, source: "import", consent: { status: "granted" }, optOut: {},
          customFields: {}, isSample: false, createdAt: now + batch * 500 + index, updatedAt: now,
        });
      }
    });
  }
  const segmentId = await owner.as.mutation(api.segments.mutations.create, {
    businessId, name: "Customers", type: "dynamic", rules: { match: "all", include: [{ field: "lifecycleStage", op: "is", value: "customer" }], exclude: [] },
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers, 1_000); // segment recount
  expect(await t.run(ctx => ctx.db.get(segmentId))).toMatchObject({ contactCount: RECIPIENTS, countStatus: "fresh" });
  const campaignId: Id<"campaigns"> = await owner.as.mutation(api.campaigns.mutations.create, { businessId, goal: "promo", name: "Big promo", segmentId });
  await owner.as.mutation(api.campaigns.mutations.update, {
    businessId, campaignId, channelStrategy: "sms_only", message: { body: "Hi {{first_name}}, 10% off this week. Reply STOP to opt out." },
    confirmations: { consent: true, smsOptOut: true },
  });
  await owner.as.mutation(api.campaigns.mutations.sendTest, { businessId, campaignId, phone: "0209999999" });
  const estimate = await owner.as.query(api.campaigns.queries.estimate, { businessId, campaignId });
  expect(estimate).toMatchObject({ exact: false, smsReachable: RECIPIENTS });
  await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId });
  await t.finishAllScheduledFunctions(vi.runAllTimers, 1_000_000);

  expect((await t.run(ctx => ctx.db.get(campaignId)))?.status).toBe("completed");
  const stats = await t.run(ctx => campaignStats(ctx, campaignId));
  expect(stats).toMatchObject({ queued: RECIPIENTS, sent: RECIPIENTS, delivered: RECIPIENTS, failed: 0, skipped: 0 });
  // Independent recount of recipient rows, page by page.
  const counts: Record<string, number> = {};
  const contacts = new Set<string>();
  let cursor: string | null = null;
  for (;;) {
    const page: { page: Array<{ status: string; contactId: string }>; continueCursor: string; isDone: boolean } = await t.run(ctx =>
      ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaignId)).paginate({ cursor, numItems: 1_000 }));
    for (const row of page.page) {
      counts[row.status] = (counts[row.status] ?? 0) + 1;
      contacts.add(row.contactId);
    }
    if (page.isDone) break;
    cursor = page.continueCursor;
  }
  expect(counts).toEqual({ delivered: RECIPIENTS });
  expect(contacts.size).toBe(RECIPIENTS);
  const [sent] = await t.run(ctx => readStats(ctx, { businessId, metric: "messages_sent", dim: `campaign:${campaignId}`, fromDay: "2026-11-25", toDay: "2026-11-25" }));
  expect(sent.count).toBe(RECIPIENTS);
}, 600_000);
