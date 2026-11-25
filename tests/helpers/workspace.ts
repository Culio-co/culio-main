/// <reference types="vite/client" />
// Shared convex-test setup for dashboard integration tests (spec §9.2).
//
//   const t = setupConvex();
//   const owner = await createUser(t, "owner@example.com");
//   const { businessId } = await createWorkspace(t, owner);
//   const agent = await createUser(t, "agent@example.com");
//   await addMember(t, businessId, agent, "agent");
//   await agent.as.query(api.inbox.queries.list, { businessId, ... });
//   await agent.as.run(ctx => requirePermission(ctx, businessId, "inbox.manage"));
import { convexTest } from "convex-test";
import { ConvexError, type Value } from "convex/values";
import { expect } from "vitest";
import schema from "../../convex/schema";
import authSchema from "../../convex/betterAuth/schema";
import { components } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import type { ErrorCode } from "../../convex/lib/errors";

const modules = import.meta.glob(["../../convex/**/*.ts", "!../../convex/betterAuth/**"]);
const authModules = import.meta.glob("../../convex/betterAuth/**/*.ts");

export type TestConvex = ReturnType<typeof setupConvex>;
export type TestUser = { id: string; email: string; name: string; as: ReturnType<TestConvex["withIdentity"]> };
export type Role = Doc<"businessMembers">["role"];

/**
 * convex-test instance with the app schema, all app modules and the Better Auth component.
 * Convex's per-transaction limits (reads, writes, index ranges, scheduled functions) are enforced.
 */
export function setupConvex() {
  const t = convexTest({ schema, modules, transactionLimits: true });
  t.registerComponent("betterAuth", authSchema, authModules);
  return t;
}

/** Better Auth user + live session; `as` calls functions with that identity. */
export async function createUser(t: TestConvex, email: string, options: { verified?: boolean; name?: string } = {}): Promise<TestUser> {
  const now = Date.now();
  const name = options.name ?? email.split("@")[0];
  const record = await t.mutation(components.betterAuth.adapter.create, { input: {
    model: "user", data: { name, email, emailVerified: options.verified ?? true, createdAt: now, updatedAt: now },
  } });
  const session = await t.mutation(components.betterAuth.adapter.create, { input: {
    model: "session", data: { userId: record._id, token: `session-${email}`, expiresAt: now + 30 * 86_400_000, createdAt: now, updatedAt: now },
  } });
  return { id: record._id, email, name, as: t.withIdentity({ subject: record._id, sessionId: session._id }) };
}

/** Default businessSettings in the shape of spec §4.1 (B's getSettings owns the real defaults). */
export function defaultSettings(businessId: Id<"businesses">): Omit<Doc<"businessSettings">, "_id" | "_creationTime"> {
  return {
    businessId,
    messaging: {
      sendWindowStart: "08:00", sendWindowEnd: "20:00", quietHoursEnabled: true, timezoneMode: "business",
      defaultOptOutText: "Reply STOP to opt out.", language: "en", followUpSlaMinutes: 60,
      autoAssign: { mode: "none", memberUserIds: [], cursor: 0 },
      requireCampaignApproval: false, pauseAutomationOnAgentReply: true,
    },
    consent: {
      optOutKeywords: ["STOP", "UNSUBSCRIBE", "NO", "CANCEL"], consentSources: ["manual", "import", "qr", "website"],
      marketingRequiresExplicitConsent: true, doubleOptIn: false, importRequiresConsent: true,
    },
    updatedAt: Date.now(),
  };
}

export type Workspace = {
  businessId: Id<"businesses">; branchId: Id<"branches">;
  whatsappChannelId: Id<"channels">; smsChannelId: Id<"channels">;
};

/**
 * Business owned by `owner`: owner membership, default branch, settings, usage row and the two
 * connected demo channels (spec §5.7). Pass `businessOverrides` to change the country, time zone…
 */
export async function createWorkspace(t: TestConvex, owner: TestUser, options: {
  businessOverrides?: Partial<Omit<Doc<"businesses">, "_id" | "_creationTime">>;
  settings?: boolean;
} = {}): Promise<Workspace> {
  return t.run(async ctx => {
    const now = Date.now();
    const businessId = await ctx.db.insert("businesses", {
      ownerUserId: owner.id, name: `${owner.name}'s business`, country: "GH", city: "Accra", timezone: "Africa/Accra", currency: "GHS",
      trialEndsAt: now + 14 * 86_400_000, sampleDataLoaded: false, createdAt: now, updatedAt: now,
      ...options.businessOverrides,
    });
    const branchId = await ctx.db.insert("branches", { businessId, name: "Main branch", isDefault: true, createdAt: now });
    await ctx.db.insert("businessMembers", {
      businessId, userId: owner.id, role: "owner", name: owner.name, email: owner.email, status: "active", branchIds: [branchId], createdAt: now,
    });
    if (options.settings !== false) await ctx.db.insert("businessSettings", defaultSettings(businessId));
    const business = (await ctx.db.get(businessId))!;
    const period = new Intl.DateTimeFormat("en-CA", { timeZone: business.timezone, year: "numeric", month: "2-digit" }).format(now).slice(0, 7);
    await ctx.db.insert("businessUsage", {
      businessId, contactCount: 0, smsCreditBalance: 0, smsCreditsReserved: 0, period,
      periodSmsSegments: 0, periodWhatsappMessages: 0, warnings: {}, updatedAt: now,
    });
    const channel = (type: "whatsapp" | "sms", displayName: string) => ctx.db.insert("channels", {
      businessId, type, provider: "demo", status: "connected", setupStep: 0, displayName,
      capabilities: { twoWay: true, media: type === "whatsapp", templates: type === "whatsapp" },
      isDefault: true, createdAt: now, updatedAt: now,
    });
    const whatsappChannelId = await channel("whatsapp", "Culio Demo");
    const smsChannelId = await channel("sms", "CULIO");
    return { businessId, branchId, whatsappChannelId, smsChannelId };
  });
}

/** Adds `user` to the business with `role` (status active unless given). */
export async function addMember(t: TestConvex, businessId: Id<"businesses">, user: TestUser, role: Role, status: "active" | "removed" = "active") {
  return t.run(ctx => ctx.db.insert("businessMembers", {
    businessId, userId: user.id, role, name: user.name, email: user.email, status, branchIds: [], createdAt: Date.now(),
    removedAt: status === "removed" ? Date.now() : undefined,
  }));
}

/** Asserts that `promise` rejects with a §5.9 ConvexError of `code`; returns its data. */
export async function expectAppError(promise: Promise<unknown>, code: ErrorCode): Promise<Record<string, unknown>> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ConvexError);
    const data = (error as ConvexError<Record<string, Value>>).data;
    expect(data).toMatchObject({ code });
    return data;
  }
  throw new Error(`Expected a ${code} error, but the call succeeded.`);
}
